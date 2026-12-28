(function () {
  try {
    var theme = (document.cookie.match(/(?:^|; )lumora-theme=([^;]+)/) || [])[1] ||
      localStorage.getItem("lumora-theme") || "light";
    var dark = theme === "dark";
    document.documentElement.classList.toggle("dark", dark);
    document.documentElement.classList.toggle("dark-root", dark);
    document.documentElement.classList.toggle("light-root", !dark);
  } catch (_) {}
})();
