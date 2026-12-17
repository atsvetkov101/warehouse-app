import { NavLink, Outlet, useNavigate } from 'react-router';
import { WarehouseSelect } from '../features/warehouse-select';
import { useAuthStore } from '../stores/auth-store';
import { useWarehouseStore } from '../stores/warehouse-store';
import { Button } from './button';

function navClass({ isActive }: { isActive: boolean }): string {
  return isActive ? 'nav-link nav-link--active' : 'nav-link';
}

export function Layout() {
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);
  const warehouseId = useWarehouseStore((state) => state.warehouseId);
  const setWarehouseId = useWarehouseStore((state) => state.setWarehouseId);
  const navigate = useNavigate();
  const isAdmin = user?.role === 'admin';

  function handleLogout() {
    logout();
    navigate('/login');
  }

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="sidebar__brand">Склад</div>
        <nav className="sidebar__nav">
          <NavLink to="/" end className={navClass}>
            Каталог
          </NavLink>
          <NavLink to="/operations" className={navClass}>
            Журнал операций
          </NavLink>
          <NavLink to="/dashboard" className={navClass}>
            Дашборд
          </NavLink>
          {isAdmin ? (
            <>
              <NavLink to="/warehouses" className={navClass}>
                Склады
              </NavLink>
              <NavLink to="/categories" className={navClass}>
                Категории
              </NavLink>
            </>
          ) : null}
        </nav>
      </aside>
      <div className="content">
        <header className="topbar">
          <div className="topbar__warehouse">
            <span className="topbar__warehouse-label">Склад:</span>
            <WarehouseSelect
              id="global-warehouse"
              includeAll
              value={warehouseId ?? ''}
              onChange={(value) => setWarehouseId(value === '' ? null : value)}
            />
          </div>
          <span className="topbar__user">
            {user?.displayName} · {isAdmin ? 'администратор' : 'сотрудник'}
          </span>
          <Button size="sm" onClick={handleLogout}>
            Выйти
          </Button>
        </header>
        <main className="page">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
