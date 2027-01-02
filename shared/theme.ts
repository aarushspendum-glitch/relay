export function nextLightTheme(current: boolean): boolean {
  return !current
}

export function themeName(lightTheme: boolean): 'light' | 'dark' {
  return lightTheme ? 'light' : 'dark'
}
