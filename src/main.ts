// First: page keys saved before the rename to Clokrix move before anything reads them.
import './rename-storage';
import { mount } from 'svelte';
import './styles/theme.css';
import './styles/app.css';
import './styles/glass.css';
import App from './App.svelte';
import { applyLook, savedLook } from './themes';
import Overlay from './Overlay.svelte';
import DesktopWidget from './DesktopWidget.svelte';
import { widgetIdFromHash } from './widgets';

const target = document.getElementById('app');
if (!target) throw new Error('#app mount point missing');

// The game overlay window loads the same page with #overlay (src-tauri/src/overlay.rs), a
// desktop widget's window with #widget=<id> (src-tauri/src/widgets.rs), and the sensor screen's
// (3.5) with #sensor-screen (src-tauri/src/sensor_screen.rs).
const overlay = location.hash === '#overlay';
const widget = !overlay && widgetIdFromHash(location.hash) != null;
if (overlay) document.documentElement.classList.add('overlay');
else if (widget) document.documentElement.classList.add('widget');
// The last look, before the first paint (the settings file corrects it once loaded).
if (!overlay) applyLook(savedLook());

if (location.hash === '#sensor-screen') void import('./SensorScreen.svelte').then(({ default: SensorScreen }) => mount(SensorScreen, { target }));
else mount(overlay ? Overlay : widget ? DesktopWidget : App, { target });
