import type { Tool } from './tools';

export interface Job { role: string; company: string; from: string; when: string; text: string; tools: Tool[]; /** Square picture in public/assets/companies. */ logo?: string }

export const jobs: Job[] = [
  {
    role: 'Full-Stack Software Engineer', company: 'Sensoft', logo: 'sensoft.webp', from: '2025', when: 'May 2025 to today',
    text: 'Mobile development on KAIROS Mobile, KAIROS Admin Tablet, KAIROS Go and SENSID. One of the first developers in the company to work with AI coding agents.',
    tools: ['flutter', 'dart', 'firebase', 'sqlite', 'kotlin', 'java'],
  },
  {
    role: 'Backend Developer', company: 'Systalink', logo: 'systalink.svg', from: '2025', when: 'March to May 2025',
    text: 'Spring Boot and PostgreSQL backend for staff management, the first part of an internal platform.',
    tools: ['java', 'spring', 'postgres'],
  },
  {
    role: 'Freelance Lead Developer', company: 'Websystech', logo: 'websystech.webp', from: '2020', when: '2020 to 2023',
    text: 'Designed, built and launched iveez.',
    tools: ['ionic', 'angular', 'typescript', 'firebase', 'figma'],
  },
  {
    role: 'Co-founder and Lead Developer', company: 'Taxibokko', logo: 'taxibokko.webp', from: '2019', when: '2019 to 2020',
    text: 'Design, front end and back end of a car-sharing app.',
    tools: ['ionic', 'angular', 'node', 'firebase', 'figma'],
  },
  {
    role: 'Android Developer', company: 'EDACY', logo: 'edacy.svg', from: '2019', when: 'March to June 2019',
    text: 'Android app for the work-learning programme.',
    tools: ['java', 'android', 'firebase'],
  },
];
