/**
 * Vidhyadhirsti — useAuth Hook
 * Consumes AuthContext cleanly in its own hook module for React Fast Refresh compatibility.
 */

import { useContext } from 'react';
import { AuthContext } from './authContextObj';

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider');
  return ctx;
}
