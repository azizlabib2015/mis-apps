import {createIcons, Accessibility, Check, ChevronDown, CigaretteOff, ConciergeBell, Copy, KeyRound, Menu, MessageCircle, Moon, Navigation, Pause, Play, Plus, Snowflake, Sun, Utensils, Wifi, X} from 'lucide';
const icons = {Accessibility, Check, ChevronDown, CigaretteOff, ConciergeBell, Copy, KeyRound, Menu, MessageCircle, Moon, Navigation, Pause, Play, Plus, Snowflake, Sun, Utensils, Wifi, X};
window.lucide = {createIcons: () => createIcons({icons})};
await import('./app.js');
// Si el 3D no carga, la web sigue con la imagen fija
import('./escena.js').catch(e => console.warn('3D no disponible:', e.message));
