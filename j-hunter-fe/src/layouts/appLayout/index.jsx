// App shell: the header (navigation, refresh button, alerts) above the page.

import { Outlet } from 'react-router-dom';
import Header from '@/components/Header';

export default function AppLayout() {
  return (
    <>
      <Header />
      <main>
        <Outlet />
      </main>
    </>
  );
}
