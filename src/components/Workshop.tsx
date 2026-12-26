import { Backdrop } from './Backdrop';
import { Process } from './Process';
import { Skills } from './Skills';

/** The lettering on the keys and the drawing uses the page's own fonts, so they have to be there first. */
const workshop = () => Promise.all([import('../scene/workshop'), document.fonts.load('700 40px "Chakra Petch"'), document.fonts.load('900 40px "Doto Variable"')]).then(([m]) => m.createWorkshop);

/** "How I build" and "Skills" share one 3D scene. */
export const Workshop = () => (
  <div data-scene="" className="workshop">
    <Backdrop load={workshop} />
    <Process />
    <Skills />
  </div>
);
