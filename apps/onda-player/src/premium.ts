import type { Ionicons } from '@expo/vector-icons';

export const PREMIUM_BENEFITS: { icon: keyof typeof Ionicons.glyphMap; title: string; text: string }[] = [
  { icon: 'grid-outline', title: 'Multipantalla', text: 'Hasta 4 canales a la vez en la misma pantalla.' },
  { icon: 'albums-outline', title: 'Listas ilimitadas', text: 'Añade todos los proveedores y listas que quieras.' },
  { icon: 'calendar-outline', title: 'Guía completa', text: 'La programación de las próximas horas de cada canal.' },
];

export type PurchaseResult = 'purchased' | 'unavailable';

/**
 * Compra de Premium: un pago único (producto no consumible), sin suscripción.
 *
 * PENDIENTE: conectar con las compras de App Store / Google Play (p. ej. RevenueCat)
 * cuando existan las cuentas de desarrollador y el producto esté creado en las tiendas.
 * Hasta entonces solo se puede activar en modo desarrollo, para probar las funciones.
 */
export async function purchasePremium(): Promise<PurchaseResult> {
  return __DEV__ ? 'purchased' : 'unavailable';
}

/**
 * Recupera una compra anterior (cambio de móvil o reinstalación). Apple exige este botón
 * en las compras únicas. PENDIENTE: consultar a la tienda; por ahora no hay nada que restaurar.
 */
export async function restorePremium(): Promise<PurchaseResult> {
  return 'unavailable';
}
