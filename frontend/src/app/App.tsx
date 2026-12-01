import { RouterProvider } from 'react-router';
import { router } from './routes';
import { AuthProvider } from './auth/AuthContext';
import { IntroSplash } from './components/IntroSplash';

export default function App() {
  return (
    <AuthProvider>
      <IntroSplash />
      <RouterProvider router={router} />
    </AuthProvider>
  );
}
