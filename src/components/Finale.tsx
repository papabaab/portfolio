import { About } from './About';
import { Backdrop } from './Backdrop';
import { Contact } from './Contact';
import { Education } from './Education';

/** The badge, the books and the letter use the page's own fonts, so they have to be there first. */
const finale = () => Promise.all([import('../scene/finale'), document.fonts.load('700 40px "Chakra Petch"'), document.fonts.load('900 40px "Doto Variable"')]).then(([m]) => m.createFinale);

/** "About me", "Education" and "Contact" share one 3D scene. */
export const Finale = () => (
  <div data-scene="" className="finale">
    <Backdrop load={finale} />
    <About />
    <Education />
    <Contact />
  </div>
);
