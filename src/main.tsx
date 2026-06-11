import React from 'react'
import ReactDOM from 'react-dom/client'
import { createBrowserRouter, RouterProvider } from 'react-router-dom'
import './index.css'
import { PlayPage } from './pages/PlayPage'
import { StageSelectPage } from './pages/StageSelectPage'
import { ChapterOpeningPage } from './pages/ChapterOpeningPage'
import { AdminPage } from './pages/AdminPage'

const router = createBrowserRouter([
  { path: '/', element: <StageSelectPage /> },
  { path: '/opening/:chapterId', element: <ChapterOpeningPage /> },
  { path: '/play/:stageSlug', element: <PlayPage /> },
  { path: '/admin', element: <AdminPage /> },
])

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <RouterProvider router={router} />
  </React.StrictMode>,
)
