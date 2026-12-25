import React from 'react'
import { createRoot } from 'react-dom/client'

const root = createRoot(document.getElementById('root'))
const token = location.hash.slice(1) || sessionStorage.getItem('capacity')
if (location.hash) {
  sessionStorage.setItem('capacity', token)
  history.replaceState(null, '', '/')
}
if (!token) {
  root.render(React.createElement('p', {}, '请在 DeepSeek Harness 中重新打开库容评估工作台。'))
} else {
  window.QwenPaw = {
    host: { React, fetch(path, init = {}) {
      const headers = new Headers(init.headers)
      headers.set('X-Capacity', token)
      return fetch(path, { ...init, headers, redirect:'error' })
    }},
    registerRoutes(_name, entries) {
      root.render(React.createElement(entries[0].component))
    }
  }
  require('../../plugins/apps/storage-capacity/src/app.jsx')
}
