function createPanelEventRouter({clickRoutes, changeRoutes}) {
  function dispatch(routes, element) {
    for (const [matches, handle] of routes) {
      if (matches(element)) return handle(element);
    }
  }
  async function handleClick(event) {
    const button = event.target.closest("button");
    if (button) return dispatch(clickRoutes, button);
  }
  async function handleChange(event) { return dispatch(changeRoutes, event.target); }
  return {handleClick, handleChange};
}
