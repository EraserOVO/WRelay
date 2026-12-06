function createPageHistory({initialPage, isDesktopHost, setActivePage}) {
  const pages = [initialPage];
  let index = 0;
  function record(nextPage, activePage, fromHistory) {
    if (!isDesktopHost || fromHistory || nextPage === activePage) return;
    pages.splice(index + 1);
    pages.push(nextPage);
    if (pages.length > 100) pages.shift();
    index = pages.length - 1;
  }
  function installMouseNavigation() {
    if (!isDesktopHost) return;
    document.addEventListener("mousedown", function (event) {
      if (event.button === 3 || event.button === 4) event.preventDefault();
    }, true);
    document.addEventListener("mouseup", function (event) {
      if (event.button !== 3 && event.button !== 4) return;
      event.preventDefault();
      const nextIndex = index + (event.button === 3 ? -1 : 1);
      if (nextIndex < 0 || nextIndex >= pages.length) return;
      index = nextIndex;
      setActivePage(pages[index], true);
    }, true);
    document.addEventListener("auxclick", function (event) {
      if (event.button === 3 || event.button === 4) event.preventDefault();
    }, true);
  }
  return {record, installMouseNavigation};
}
