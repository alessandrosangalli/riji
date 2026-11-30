import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'io.github.alessandrosangalli.riji',
  appName: 'Riji',
  webDir: 'dist',
  android: {
    backgroundColor: '#111110',
  },
  plugins: {
    // only Google is used: keep the Facebook SDK and its ad permissions out of the APK
    SocialLogin: {
      providers: { google: true, facebook: false, apple: false, twitter: false },
      logLevel: 1,
    },
    LocalNotifications: {
      smallIcon: 'ic_stat_riji',
      iconColor: '#1b1b1a',
    },
  },
}

export default config
