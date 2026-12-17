import { site } from '../config/site'
import type { ToolEntry } from '../registry/types'
import { DataInfo } from './DataInfo'

const YEAR = new Date().getFullYear()

export function Footer({ tool }: { tool?: ToolEntry }) {
  return (
    <footer className="usa-footer usa-footer--slim">
      <div className="usa-footer__primary-section">
        <div className="grid-container">
          <ul className="usa-list usa-list--unstyled">
            <li>
              <a href={site.vdpUrl}>{site.vdpLabel}</a>
            </li>
          </ul>
        </div>
      </div>
      <div className="usa-footer__secondary-section">
        <div className="grid-container">
          <DataInfo tool={tool} />
          <p className="margin-0">
            &copy; {YEAR} {site.copyrightHolder}
          </p>
        </div>
      </div>
    </footer>
  )
}
