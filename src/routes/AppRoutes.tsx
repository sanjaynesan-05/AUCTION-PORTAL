import { Routes, Route, Navigate } from 'react-router-dom';
import { lazy, Suspense } from 'react';
import RoleGuard from '../components/common/RoleGuard';
import { LoadingScreen } from '../components/Loading';

// Lazy load components for better performance
const Login = lazy(() => import('../pages/Login'));
const AdminPanel = lazy(() => import('../pages/AdminPanel'));
const PresenterPanel = lazy(() => import('../pages/PresenterPanel'));
const PlayersPage = lazy(() => import('../pages/PlayersPage'));
const TeamPanel = lazy(() => import('../pages/TeamPanel'));
const Simulator = lazy(() => import('../pages/Simulator'));
const Unauthorized = lazy(() => import('../pages/Unauthorized'));

export default function AppRoutes() {
  return (
    <Suspense fallback={<LoadingScreen />}>
      <Routes>
        <Route path="/" element={<Navigate to="/login" replace />} />
        <Route path="/login" element={<Login />} />
        <Route
          path="/admin"
          element={
            <RoleGuard allowed={['admin']}>
              <AdminPanel />
            </RoleGuard>
          }
        />
        <Route
          path="/presenter"
          element={
            <RoleGuard allowed={['presenter']}>
              <PresenterPanel />
            </RoleGuard>
          }
        />
        <Route
          path="/team"
          element={
            <RoleGuard allowed={['team']}>
              <TeamPanel />
            </RoleGuard>
          }
        />
        <Route path="/players" element={<PlayersPage />} />
        <Route path="/simulator" element={<Simulator />} />
        <Route path="/unauthorized" element={<Unauthorized />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </Suspense>
  );
}
