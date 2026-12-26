import { useEffect } from 'react';
import { SiteHeader } from './components/SiteHeader';
import { Intro } from './components/Intro';
import { Work } from './components/Work';
import { Experience } from './components/Experience';
import { Workshop } from './components/Workshop';
import { Finale } from './components/Finale';
import { SectionBar } from './components/SectionBar';

export default function App() {
  // A link to a section: the browser looks for it before the page has been drawn, so it is looked up again
  useEffect(() => { if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: 'instant' }); }, []);
  return (
    <>
      <SiteHeader />
      <main className="overflow-x-clip">
        <Intro />
        <Work />
        <Experience />
        <Workshop />
        <Finale />
      </main>
      <SectionBar />
    </>
  );
}
