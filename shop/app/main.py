"""Copper Kettle Supply: the small demo shop that WireGhost watches.

Pages: product list, product page, cart, checkout (no payment is taken), order confirmation.
The cart lives in a plain cookie ("id:qty,id:qty"); prices and stock always come from the database.
"""
import secrets
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Form, HTTPException, Request
from fastapi.responses import HTMLResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates

from .db import Order, OrderItem, Product, SessionLocal, init_db

HERE = Path(__file__).parent
MAX_QTY = 10


@asynccontextmanager
async def lifespan(_: FastAPI):
    init_db()
    yield


app = FastAPI(title="Copper Kettle Supply", lifespan=lifespan, docs_url=None, redoc_url=None)
app.mount("/static", StaticFiles(directory=HERE / "static"), name="static")
templates = Jinja2Templates(directory=HERE / "templates")
templates.env.filters["money"] = lambda cents: f"${cents / 100:,.2f}"


def read_cart(request: Request) -> dict[int, int]:
    cart: dict[int, int] = {}
    for part in request.cookies.get("cart", "").split(","):
        pid, _, qty = part.partition(":")
        if pid.isdigit() and qty.isdigit() and 0 < int(qty) <= MAX_QTY:
            cart[int(pid)] = int(qty)
    return cart


def cart_response(url: str, cart: dict[int, int]) -> RedirectResponse:
    resp = RedirectResponse(url, status_code=303)
    value = ",".join(f"{p}:{q}" for p, q in cart.items())
    if value:
        resp.set_cookie("cart", value, max_age=7 * 24 * 3600, httponly=True, samesite="lax")
    else:
        resp.delete_cookie("cart")
    return resp


def cart_lines(db, cart: dict[int, int]):
    products = {p.id: p for p in db.query(Product).filter(Product.id.in_(cart)).all()} if cart else {}
    lines = [(products[pid], min(qty, products[pid].stock)) for pid, qty in cart.items() if pid in products]
    lines = [(p, q) for p, q in lines if q > 0]
    return lines, sum(p.price_cents * q for p, q in lines)


def render(request: Request, name: str, **ctx) -> HTMLResponse:
    ctx["cart_count"] = sum(read_cart(request).values())
    return templates.TemplateResponse(request, name, ctx)


@app.get("/", response_class=HTMLResponse)
def home(request: Request):
    with SessionLocal() as db:
        products = db.query(Product).order_by(Product.id).all()
    return render(request, "index.html", products=products)


@app.get("/p/{slug}", response_class=HTMLResponse)
def product(request: Request, slug: str):
    with SessionLocal() as db:
        p = db.query(Product).filter_by(slug=slug).first()
    if not p:
        raise HTTPException(404)
    return render(request, "product.html", p=p)


@app.post("/cart/add")
def cart_add(request: Request, product_id: int = Form(), qty: int = Form(1)):
    cart = read_cart(request)
    with SessionLocal() as db:
        p = db.get(Product, product_id)
    if not p:
        raise HTTPException(404)
    cart[p.id] = max(1, min(cart.get(p.id, 0) + qty, MAX_QTY, p.stock))
    return cart_response("/cart", cart)


@app.post("/cart/update")
def cart_update(request: Request, product_id: int = Form(), qty: int = Form()):
    cart = read_cart(request)
    if qty <= 0:
        cart.pop(product_id, None)
    else:
        cart[product_id] = min(qty, MAX_QTY)
    return cart_response("/cart", cart)


@app.get("/cart", response_class=HTMLResponse)
def cart_page(request: Request):
    with SessionLocal() as db:
        lines, total = cart_lines(db, read_cart(request))
    return render(request, "cart.html", lines=lines, total=total)


@app.get("/checkout", response_class=HTMLResponse)
def checkout_page(request: Request):
    with SessionLocal() as db:
        lines, total = cart_lines(db, read_cart(request))
    if not lines:
        return RedirectResponse("/cart", status_code=303)
    return render(request, "checkout.html", lines=lines, total=total, error=None, form={})


@app.post("/checkout", response_class=HTMLResponse)
def checkout(request: Request, name: str = Form(""), email: str = Form(""), address: str = Form("")):
    form = {"name": name.strip(), "email": email.strip(), "address": address.strip()}
    with SessionLocal() as db:
        lines, total = cart_lines(db, read_cart(request))
        if not lines:
            return RedirectResponse("/cart", status_code=303)
        if not all(form.values()) or "@" not in form["email"]:
            return render(request, "checkout.html", lines=lines, total=total, form=form,
                          error="Please fill in your name, a valid email and a delivery address.")
        order = Order(code="CK-" + secrets.token_hex(3).upper(), total_cents=total, **form)
        for p, q in lines:
            order.items.append(OrderItem(product_id=p.id, qty=q, unit_cents=p.price_cents))
            p.stock -= q
        db.add(order)
        db.commit()
        code = order.code
    resp = RedirectResponse(f"/order/{code}", status_code=303)
    resp.delete_cookie("cart")
    return resp


@app.get("/order/{code}", response_class=HTMLResponse)
def order_page(request: Request, code: str):
    with SessionLocal() as db:
        order = db.query(Order).filter_by(code=code).first()
        if not order:
            raise HTTPException(404)
        items = [(i.product.name, i.qty, i.unit_cents) for i in order.items]
    return render(request, "order.html", order=order, items=items)


@app.get("/health")
def health():
    """Used by the lab's load checks; also handy to confirm the shop is down while web-01 is isolated."""
    return {"ok": True}
