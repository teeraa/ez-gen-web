import s from "./shell.module.css"

/** Same footprint as the chrome, shown while the session is checked, so nothing jumps. */
export function ChromeSkeleton() {
  return (
    <>
      <aside className={s.sidebar} aria-hidden />
      <header className={s.topbar} aria-hidden />
    </>
  )
}
