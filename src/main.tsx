import React from 'react'
import ReactDOM from 'react-dom/client'
import { createBrowserRouter, RouterProvider } from 'react-router-dom'
import './index.css'
import { PlayPage } from './pages/PlayPage'
import { AdminPage } from './pages/AdminPage'

const router = createBrowserRouter([
  { path: '/', element: <PlayPage /> },
  { path: '/play/:stageSlug', element: <PlayPage /> },
  { path: '/admin', element: <AdminPage /> },
])

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <RouterProvider router={router} />
  </React.StrictMode>,
)
