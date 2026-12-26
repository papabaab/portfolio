let known: boolean | undefined;
/** Whether this computer has a graphics card for the scenes. Without one every picture takes seconds and freezes the page, so nothing 3D is even downloaded. */
export const can3d = () => {
  if (known === undefined) {
    const gl = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true });
    known = !!gl;
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    document.documentElement.classList.toggle('flat', !known);
  }
  return known;
};
