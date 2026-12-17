import { useState } from 'react'
import { Link, NavLink } from 'react-router'
import { site } from '../config/site'
import type { ToolEntry } from '../registry/types'

/** Header with the toolbox name and navigation. The menu collapses on narrow windows. */
export function Header({ tools }: { tools: readonly ToolEntry[] }) {
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)
  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `usa-nav__link${isActive ? ' usa-current' : ''}`

  return (
    <>
      <div
        className={`usa-overlay${open ? ' is-visible' : ''}`}
        onClick={close}
      />
      <header className="usa-header usa-header--basic">
        <div className="usa-nav-container">
          <div className="usa-navbar">
            <div className="usa-logo">
              <Link to="/" onClick={close}>
                <em className="usa-logo__text">{site.name}</em>
              </Link>
              <p className="margin-0 font-sans-3xs">{site.organization}</p>
            </div>
            <button
              type="button"
              className="usa-menu-btn"
              aria-expanded={open}
              aria-controls="primary-nav"
              onClick={() => setOpen(!open)}
            >
              Menu
            </button>
          </div>
          <nav
            id="primary-nav"
            aria-label="Tools"
            className={`usa-nav${open ? ' is-visible' : ''}`}
          >
            <button type="button" className="usa-nav__close" onClick={close}>
              Close menu
            </button>
            <ul className="usa-nav__primary usa-accordion">
              <li className="usa-nav__primary-item">
                <NavLink to="/" end className={linkClass} onClick={close}>
                  <span>Tool list</span>
                </NavLink>
              </li>
              {tools.map((tool) => (
                <li key={tool.id} className="usa-nav__primary-item">
                  <NavLink
                    to={tool.route}
                    className={linkClass}
                    onClick={close}
                  >
                    <span>{tool.name}</span>
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </header>
    </>
  )
}
