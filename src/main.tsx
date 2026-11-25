import React from 'react';
import { createRoot } from 'react-dom/client';
import BluRayShelf from '@/components/ui/blu-ray-shelf';
import { seeds } from '@/lib/collection';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <main>
      <BluRayShelf movies={seeds} />
    </main>
  </React.StrictMode>,
);
