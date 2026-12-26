import { FormEvent, useRef, useState } from 'react';
import { useInView } from 'framer-motion';
import { Download, Github, Linkedin } from 'lucide-react';
import { siWhatsapp } from 'simple-icons';
import { GITHUB, LINKEDIN, RESUME, RESUME_FR, WHATSAPP } from '../data/links';
import { Decode } from './Decode';

/** EmailJS, called directly. The template shows email and message, so the name goes into the message as well. */
const send = async ({ name, email, message }: Record<string, string>) => {
  const answer = await fetch('https://api.emailjs.com/api/v1.0/email/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      service_id: 'service_9fn120w', template_id: 'template_r5fqasp', user_id: 'ZSef922uUunYsrFm_', // public by design: they only allow sending to Papa
      template_params: { name, email, reply_to: email, message: `${message}\n\n${name}\n${email}` },
    }),
  });
  if (!answer.ok) throw new Error(await answer.text());
};

const link = 'flex min-h-12 items-center gap-2.5 rounded-full border border-mist/40 bg-night/40 px-5 font-semibold text-ink transition-[border-color,transform] duration-200 hover:border-sky active:scale-[.97]';

/** What the visitor writes appears on the letter in the bottle (scene/finale.ts). Once it is really sent, the bottle leaves. */
export const Contact = () => {
  const title = useRef<HTMLHeadingElement>(null);
  const titled = useInView(title, { amount: 0.5, once: true });
  const bottle = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<'' | 'sending' | 'sent' | 'failed'>('');
  const write = (text: string) => bottle.current!.dispatchEvent(new CustomEvent('letter', { detail: text }));

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (state === 'sending') return;
    const form = e.currentTarget;
    setState('sending');
    try {
      await send(Object.fromEntries(new FormData(form)) as Record<string, string>);
      setState('sent');
      form.reset();
      bottle.current!.dispatchEvent(new Event('sent'));
    } catch (error) {
      console.warn('The message was not sent.', error);
      setState('failed');
    }
  };

  return (
    <section id="contact" aria-labelledby="contact-title" className="relative mx-auto max-w-[1360px] px-5 pb-10 pt-36 md:px-10 lg:pt-44">
      <div className="grid gap-x-14 gap-y-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <div data-quiet="">
          <h2 ref={title} id="contact-title" className="text-[clamp(2.75rem,5.6vw,5.25rem)] font-bold leading-[0.98] tracking-[-0.03em] text-ink"><Decode active={titled}>Have something worth building?</Decode></h2>
          <p className="mt-6 max-w-[38ch] text-pretty text-xl font-medium leading-relaxed text-mist">Tell me about the job or the project. Two lines are enough to start.</p>
          <form onSubmit={submit} onInput={(e) => { if (state !== 'sending') setState(''); write(new FormData(e.currentTarget).get('message') as string); }} className="mt-9 grid max-w-[40rem] gap-5 sm:grid-cols-2">
            <label className="field">Name<input name="name" type="text" autoComplete="name" required maxLength={100} /></label>
            <label className="field">Email<input name="email" type="email" autoComplete="email" required maxLength={200} /></label>
            <label className="field sm:col-span-2">Message<textarea name="message" rows={5} required maxLength={5000} /></label>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-3 sm:col-span-2">
              <button type="submit" aria-disabled={state === 'sending'} className="shine rounded-full bg-sky px-8 py-4 font-semibold text-night transition-transform duration-200 hover:-translate-y-0.5 active:scale-[.97] aria-disabled:opacity-60">Send message</button>
              <p role="status" className="min-h-7 flex-1 basis-56 font-semibold text-ink">
                {state === 'sent' && 'Thank you, your message is on its way.'}
                {state === 'failed' && 'Your message wasn’t sent. Please try again, or write to me on WhatsApp.'}
              </p>
            </div>
          </form>
          <ul className="mt-9 flex flex-wrap gap-3">
            <li><a className={link} href={WHATSAPP} target="_blank" rel="noreferrer"><svg viewBox="0 0 24 24" width={20} fill="currentColor" aria-hidden="true"><path d={siWhatsapp.path} /></svg>WhatsApp</a></li>
            <li><a className={link} href={LINKEDIN} target="_blank" rel="noreferrer"><Linkedin size={20} aria-hidden="true" />LinkedIn</a></li>
            <li><a className={link} href={GITHUB} target="_blank" rel="noreferrer"><Github size={20} aria-hidden="true" />GitHub</a></li>
            <li><a className={link} href={RESUME} download><Download size={20} aria-hidden="true" />Download my resume</a></li>
            <li><a className={link} href={RESUME_FR} hrefLang="fr" lang="fr" download><Download size={20} aria-hidden="true" />Mon CV en français</a></li>
          </ul>
        </div>
        <div ref={bottle} data-bottle="" className="h-[30rem] lg:h-[46rem]" />
      </div>
      <footer className="mt-16 border-t border-sky/20 pt-7 text-mist">© {new Date().getFullYear()} Papa Amadou Diallo</footer>
    </section>
  );
};
