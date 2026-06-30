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

// 새 배포 후 캐시된 옛 HTML이 사라진 청크를 부를 때(text/html MIME 에러) 한 번 자동 새로고침
window.addEventListener('vite:preloadError', () => {
  if (!sessionStorage.getItem('reloadedForChunk')) {
    sessionStorage.setItem('reloadedForChunk', '1')
    window.location.reload()
  }
})

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <RouterProvider router={router} />
  </React.StrictMode>,
)
