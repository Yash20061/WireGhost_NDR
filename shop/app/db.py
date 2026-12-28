"""Database setup. SQLite locally; in the AWS lab DATABASE_URL points at Postgres on db-01."""
import os
from datetime import datetime, timezone

from sqlalchemy import ForeignKey, String, create_engine
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship, sessionmaker

DATABASE_URL = os.environ.get("SHOP_DATABASE_URL", "sqlite:///./shop.db")

engine = create_engine(
    DATABASE_URL,
    **({"connect_args": {"check_same_thread": False}} if DATABASE_URL.startswith("sqlite") else {"pool_pre_ping": True}),
)
SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


def now() -> datetime:
    return datetime.now(timezone.utc)


class Product(Base):
    __tablename__ = "products"
    id: Mapped[int] = mapped_column(primary_key=True)
    slug: Mapped[str] = mapped_column(String(60), unique=True)
    name: Mapped[str] = mapped_column(String(120))
    blurb: Mapped[str] = mapped_column(String(300))
    price_cents: Mapped[int]
    stock: Mapped[int]
    colour: Mapped[str] = mapped_column(String(7))  # tile colour for the placeholder image


class Order(Base):
    __tablename__ = "orders"
    id: Mapped[int] = mapped_column(primary_key=True)
    code: Mapped[str] = mapped_column(String(12), unique=True)
    name: Mapped[str] = mapped_column(String(120))
    email: Mapped[str] = mapped_column(String(200))
    address: Mapped[str] = mapped_column(String(400))
    total_cents: Mapped[int]
    created_at: Mapped[datetime] = mapped_column(default=now)
    items: Mapped[list["OrderItem"]] = relationship(back_populates="order", cascade="all, delete-orphan")


class OrderItem(Base):
    __tablename__ = "order_items"
    id: Mapped[int] = mapped_column(primary_key=True)
    order_id: Mapped[int] = mapped_column(ForeignKey("orders.id"))
    product_id: Mapped[int] = mapped_column(ForeignKey("products.id"))
    qty: Mapped[int]
    unit_cents: Mapped[int]
    order: Mapped[Order] = relationship(back_populates="items")
    product: Mapped[Product] = relationship()


PRODUCTS = [
    ("enamel-mug", "Enamel camp mug", "A sturdy 350 ml mug that survives drops, campfires and Monday mornings.", 1400, 40, "#e0634f"),
    ("wool-beanie", "Merino beanie", "Soft, warm and not itchy. One size, folds into a pocket.", 2600, 25, "#4f6fe0"),
    ("field-notebook", "Field notebook (3-pack)", "Pocket notebooks with dot-grid pages and a tough card cover.", 1200, 60, "#d9a23a"),
    ("canvas-tote", "Canvas tote bag", "Heavy cotton tote with an inside pocket for keys.", 1800, 35, "#3f9a7a"),
    ("brass-pen", "Brass pocket pen", "Solid brass, takes standard refills, ages nicely.", 3200, 15, "#b08a3e"),
    ("water-bottle", "Steel water bottle", "Keeps drinks cold for 24 hours. 750 ml, leak-proof lid.", 2400, 30, "#5a8fb0"),
]


def init_db() -> None:
    Base.metadata.create_all(engine)
    with SessionLocal() as db:
        if db.query(Product).count() == 0:
            db.add_all(Product(slug=s, name=n, blurb=b, price_cents=p, stock=q, colour=c) for s, n, b, p, q, c in PRODUCTS)
            db.commit()
