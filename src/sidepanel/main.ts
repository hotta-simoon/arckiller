import { mount } from 'svelte';
import './app.css';
import App from './App.svelte';

// 検証4用: パネルを開いた時刻からの経過を測るための目印
performance.mark('panel-start');
export default mount(App, { target: document.getElementById('app')! });
