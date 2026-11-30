import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';
import { reloadOnRestore } from './app/auth/restore';

reloadOnRestore(window, () => location.reload());

bootstrapApplication(App, appConfig)
  .catch((err) => console.error(err));
