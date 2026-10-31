export interface TopbarThemeToggleProps {
  isDarkMode?: boolean;
  onToggle?: () => void;
  onToggleDarkMode?: () => void; // Alias for onToggle
  className?: string;
}

