import { useEffect, useRef, type ReactNode } from 'react'

/** Native <dialog>: focus trap, Escape to close and inert background come for free. */
export function Dialog({ open, onClose, title, description, children, footer }: {
  open: boolean; onClose: () => void; title: string; description?: ReactNode; children: ReactNode; footer: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onCancel={(e) => { e.preventDefault(); onClose() }}
      aria-labelledby="dlg-title"
      className="m-auto mt-[12vh] w-[min(560px,calc(100vw-32px))] rounded-[14px] border border-control-border bg-surface p-0 text-text shadow-dialog"
    >
      {open && (
        <>
          <div className="px-6 pt-[22px] pb-1.5">
            <h2 id="dlg-title" className="m-0 font-display text-[21px] font-semibold text-text">{title}</h2>
            {description && <p className="mt-1.5 mb-0 text-body">{description}</p>}
          </div>
          <div className="flex flex-col gap-3.5 px-6 py-3.5">{children}</div>
          <div className="flex justify-end gap-2.5 px-6 pt-3.5 pb-[22px]">{footer}</div>
        </>
      )}
    </dialog>
  )
}
