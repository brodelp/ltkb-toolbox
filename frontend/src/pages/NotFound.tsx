import { Link } from 'react-router'
import { Page } from '../layout/components'

export function NotFound() {
  return (
    <Page title="Page not found">
      <p>
        There is no page at this address.{' '}
        <Link to="/">Go to the tool list</Link>.
      </p>
    </Page>
  )
}
