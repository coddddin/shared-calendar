import React from 'react';
import { createRoot } from 'react-dom/client';
import Main from '../../src/Main';
import Login from '../../src/Login';

createRoot(document.getElementById('root')).render(
  new URLSearchParams(window.location.search).get('view') === 'login'
    ? <Login />
    : <Main user={{ uid: 'preview-user', email: 'preview@example.com' }} />
);
