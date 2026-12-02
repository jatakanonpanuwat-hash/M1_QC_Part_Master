import { RouterProvider } from 'react-router';
import { MotionConfig } from 'motion/react';
import { DEFAULT_TRANSITION } from './lib/motion';
import { router } from './routes';
import { AuthProvider } from './auth/AuthContext';
import { LogoIntro } from './components/LogoIntro';

export default function App() {
  return (
    <MotionConfig reducedMotion="user" transition={DEFAULT_TRANSITION}>
      <AuthProvider>
        <LogoIntro />
        <RouterProvider router={router} />
      </AuthProvider>
    </MotionConfig>
  );
}
