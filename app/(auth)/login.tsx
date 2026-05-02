import { useEffect } from 'react';
import { router } from 'expo-router';

export default function LoginScreen() {
  useEffect(() => {
    router.replace('/(auth)/phone');
  }, []);

  return null;
}
