import { BrowserRouter } from 'react-router-dom'
import { AppRoute } from '@/routes/AppRoute'
import { StoreTimezoneProvider } from '@/context/StoreTimezone'

export default function App() {
  return (
    <BrowserRouter>
      <StoreTimezoneProvider><AppRoute /></StoreTimezoneProvider>
    </BrowserRouter>
  )
}
