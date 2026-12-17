import { Page } from './components'

/** Shown in place of a tool whose data could not be loaded (TB-17). */
export function DataLoadError() {
  return (
    <Page title="Data unavailable">
      <div className="usa-alert usa-alert--error" role="alert">
        <div className="usa-alert__body">
          <p className="usa-alert__text">
            This tool&apos;s data could not be loaded. Try again later.
          </p>
        </div>
      </div>
    </Page>
  )
}
