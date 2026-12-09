// Load saved theme
const savedTheme = StorageHelper.load('pos_theme', 'light');

// Apply saved theme
document.documentElement.setAttribute('data-theme', savedTheme);

// Save theme when button is clicked
themeToggle.addEventListener('click', () => {
    const currentTheme = document.documentElement.getAttribute('data-theme');

    const newTheme = currentTheme === 'dark' ? 'light' : 'dark';

    document.documentElement.setAttribute('data-theme', newTheme);

    StorageHelper.save('pos_theme', newTheme);
});