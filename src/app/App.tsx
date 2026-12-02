import { BrowserRouter } from 'react-router-dom'
import { ToastProvider } from '@/components/ui/ToastProvider'
import { BloomProvider } from '@/hooks/BloomProvider'
import { AppRoutes } from './routes'

export function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <BloomProvider>
          <AppRoutes />
        </BloomProvider>
      </ToastProvider>
    </BrowserRouter>
  )
}

export default App
