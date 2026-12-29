import type { Certification, Contact, Institution, Post, Project } from './types'

export const summary =
  'AI Engineer & Tech Lead — agentic AI systems from architecture to client deployment'

export const institutions: Institution[] = [
  {
    id: 'accenture',
    name: 'Accenture',
    kind: 'work',
    role: 'Technology R&D Associate Principal',
    location: 'Remote (US)',
    dates: 'Feb 2023 - Present',
    logo: '/logos/accenture.svg',
    paragraphs: [
      {
        text: "Alec leads engineering teams that design, build and ship agentic AI systems, both for Accenture's clients and for the firm's own reusable platforms. His teams have numbered in the tens of engineers, and the work has helped win contracts each worth tens of millions of dollars. On most engagements he owns the system from the first architecture sketch to deployment in the client's own cloud.",
      },
      {
        lead: 'Document intelligence in regulated industries.',
        text: 'Much of his client work has been in lending, financial operations and legal review: agent pipelines that read, extract and validate documents arriving in many formats and languages, then route them into a single workflow. On one lending engagement this cut a review that took about two weeks to under a day. The same patterns carried into mortgage processing, contract analysis, and a knowledge assistant for the automotive industry covering marketing and trade analysis.',
      },
      {
        lead: 'Making agents dependable.',
        text: 'He built golden-dataset regression evals: curated inputs with expected outputs, run automatically as a regression suite, with analysis agents that trace a changed output back to its cause. On the safety side he designed role-based access control through custom agent hooks and an architecture for resisting jailbreak attempts.',
      },
      {
        lead: 'Internal platforms.',
        text: "Inside the firm he helped fold more than sixty starter codebases into one agentic framework, then captured each solution's requirements and architecture as an agent skill, so a project can be generated fresh in a client's language and stack instead of forking and maintaining an old codebase. He also built tooling that converts varied orchestration logic into LangGraph, led a proof of concept for an agent that runs security and vulnerability tests, helped design a system that assembles an enterprise ontology from ingested documents, and built a warehouse digital twin in NVIDIA Omniverse to map what the platform can do.",
      },
      {
        lead: 'Teaching teams to build with AI.',
        text: "As an AI engineering subject-matter expert, he runs workshops and pair-programming sessions for client developers on prompt and context engineering, RAG, agents, agentic evals, knowledge graphs and spec-driven development. The goal is understanding that lasts, so teams build their own practices instead of following playbooks that go stale within months.",
      },
    ],
    applied: ['Python', 'TypeScript', 'LangGraph', 'MCP', 'OpenAI and Anthropic models', 'Vector databases', 'FastAPI', 'React', 'Azure', 'GCP', 'AWS', 'Snowflake', 'Databricks'],
  },
  {
    id: 'troutwood',
    name: 'Troutwood',
    kind: 'work',
    role: 'Team Lead / Project Manager / Software Engineer',
    location: 'Pittsburgh, PA',
    dates: 'Jan 2022 - Dec 2022',
    logo: '/logos/troutwood.svg',
    paragraphs: [
      {
        text: 'Troutwood is a Pittsburgh fintech start-up whose mission is to give Gen Z an institutional-quality personal financial plan, the knowledge to use it, and the tools to become financially independent. Its app teaches financial literacy, runs Monte Carlo projections that show how likely a user is to reach a savings goal, and builds budgeting and saving plans around the result.',
      },
      {
        lead: 'Troutwood Pro.',
        text: "As the year-long studio capstone of his Carnegie Mellon degree, Alec led a five-person team that built Troutwood Pro, the app's subscription tier, from an empty repository. The core of the work was moving the company's Excel-based financial model, written by asset-management veterans, into a serverless Python service on AWS that projects a user's balance sheet and net worth decades ahead and sweeps spare cash toward paying down high-interest debt or into long-term investments. The team designed the React Native app around that model: plain-language inputs for accounts, income and spending, a breakdown of finances by category, net-worth projections, and income-based budgeting.",
      },
      {
        lead: 'How the team worked.',
        text: 'Alec was team lead, project manager and product owner. He chose a three-phase Scrum process suited to a product built from nothing: requirements, architecture and backlog planning up front, sprints with regular reviews for the client in the middle, and deployment, system testing and handover documentation at the end. Alongside the code, he owned the work breakdown, risk and quality plans, and coached the team toward managing itself.',
      },
    ],
    applied: ['React Native', 'Python', 'AWS', 'Serverless', 'Docker', 'Software architecture', 'Scrum', 'Requirements engineering'],
  },
  {
    id: 'jci',
    name: 'Johnson Controls Inc.',
    kind: 'work',
    role: 'Software Engineer',
    location: 'Milwaukee, WI',
    dates: 'May 2017 - Aug 2021',
    logo: '/logos/jci.svg',
    paragraphs: [
      {
        text: "Over four years at Johnson Controls, starting as an intern, Alec built the software that connects buildings to the cloud. On Metasys, the company's flagship building automation system, he wrote .NET services that carry and process data between building management systems and equipment controllers. For Hitachi's Air Cloud HVAC apps he engineered the IoT hub behind a cross-platform web app, along with weather-data collection and sensor streaming on Azure.",
      },
      {
        lead: 'Advanced development.',
        text: 'In the advanced development group he built proofs of concept ahead of the product line: model-predictive control applications that optimise central energy plants and variable refrigerant flow systems, a cloud IoT platform for building data, and a microservices redesign of a monolithic legacy product, with an assessment of its risk, security, resource and performance impact.',
      },
    ],
    applied: ['C#', '.NET', 'Azure', 'IoT', 'Microservices', 'Model-predictive control'],
  },
  {
    id: 'cmu',
    name: 'Carnegie Mellon University',
    kind: 'education',
    role: 'Master of Software Engineering, Institute for Software Research',
    location: 'Pittsburgh, PA',
    dates: 'Aug 2021 - Dec 2022',
    logo: '/logos/cmu.svg',
    paragraphs: [
      {
        text: "Carnegie Mellon's Master of Software Engineering is built as much around leading engineering work as doing it, and much of Alec's time there went into the soft skills: leadership, management and communication. Coursework in project management and negotiation sat beside software architecture, DevOps, quality assurance, requirements and agile methods, and the year-long studio capstone put them into practice: on Troutwood Pro, described above, he led a five-person team and was its link to the company. On the side he took applied machine learning, deep learning, blockchains and quantum programming.",
      },
      {
        lead: 'Projects.',
        text: 'For a blockchain course he wrote agent-based simulations in Python of proof-of-stake protocols to study how wealth concentrates among participants, then modelled protocol changes that counter it. In Note-zart he trained a TensorFlow sequence model on a dataset of MIDI files to generate music by predicting each next note from the sixty-four before it, and built a streaming layer that reads notes from a MIDI keyboard in real time.',
        link: { label: 'Note-zart on GitHub', href: 'https://github.com/alecyuverymuch/note-zart' },
      },
    ],
    applied: ['Python', 'TensorFlow', 'Machine learning', 'Agent-based modelling', 'Software architecture', 'DevOps'],
  },
  {
    id: 'uw',
    name: 'University of Wisconsin - Madison',
    kind: 'education',
    role: 'B.S. Computer Science, Minor in Mathematics',
    location: 'Madison, WI',
    dates: 'Aug 2014 - May 2018',
    logo: '/logos/uw.svg',
    paragraphs: [
      {
        text: 'At UW-Madison Alec earned a B.S. in Computer Science with a minor in Mathematics, with coursework in artificial intelligence, pattern recognition, algorithms, databases, operating systems and cryptography. Before graduating he started at Johnson Controls as an advanced development intern.',
      },
      {
        lead: 'Squirelfeed.',
        text: "In 2016 he joined the technical team at Squirelfeed, a Madison start-up in gBeta, gener8tor's accelerator for early-stage companies. Squirelfeed was an online marketplace where local chefs and small food businesses sold to students on campus, with scheduled deliveries; the team built the store in Ruby on Rails.",
      },
    ],
    applied: ['Ruby on Rails', 'Algorithms', 'Databases', 'Artificial intelligence'],
  },
]

export const certifications: Certification[] = [
  { name: 'Titanium AI Engineer', issuer: 'AI Aspire', dates: 'Jul 2026 - Jun 2027' },
  { name: 'Claude Certified Architect – Foundations', issuer: 'Anthropic', dates: 'Apr 2026 - Oct 2026' },
]

export const projects: Project[] = [
  {
    title: 'Photography portfolio demo',
    description: 'A demo portfolio site for a landscape photographer. A 3D camera hangs over a clearing that turns from summer to autumn to winter as you scroll, then opens into a viewfinder gallery with each photo\'s shutter, aperture and ISO.',
    url: 'https://alecyuverymuch-gallery.vercel.app',
  },
]

export const posts: Post[] = [
  { title: 'The Evolving Landscape of AI Coding', date: 'Dec 2026', url: 'https://medium.com/@alecyuverymuch/the-evolving-landscape-of-ai-coding-7ee55fb57940' },
  { title: "Did AI Start the Countdown to the Next Y2K?", date: 'Dec 2026', url: 'https://medium.com/@alecyuverymuch/did-ai-start-the-countdown-to-the-next-y2k-514ab4f5b96c' },
  { title: 'The Riemann Hypothesis Is Solved. Why Is It So Quiet?', date: 'Nov 2026', url: 'https://medium.com/@alecyuverymuch/the-riemann-hypothesis-is-solved-why-is-it-so-quiet-e03cb2052989' },
  { title: 'Sycophancy: Limits of LLM-as-Judge', date: 'Jun 2026', url: 'https://medium.com/@alecyuverymuch/sycophancy-limits-of-llm-as-judge-7838f5a9a9e6' },
  { title: 'Learnings on Using Claude Code, Part 2', date: 'Jun 2026', url: 'https://medium.com/@alecyuverymuch/learnings-on-using-claude-code-part-2-bee4aa55fc3c' },
  { title: 'Learnings on Using Claude Code, Part 1', date: 'Jun 2026', url: 'https://medium.com/@alecyuverymuch/learnings-on-using-claude-code-part-1-51bbe17d86e1' },
  { title: 'How AI Reshapes Cybersecurity', date: 'Jun 2026', url: 'https://medium.com/@alecyuverymuch/how-ai-reshapes-cybersecurity-03e87712a834' },
  { title: 'Agent Harnesses: The Magic Not in the Model', date: 'Jun 2026', url: 'https://medium.com/@alecyuverymuch/agent-harnesses-the-magic-not-in-the-model-38e2a2355ce4' },
  { title: 'AI-Assisted Coding: The New Abstraction Layer', date: 'Jun 2026', url: 'https://medium.com/@alecyuverymuch/ai-assisted-coding-the-new-abstraction-layer-5f6b247c556e' },
  { title: 'Game Theory Optimizations', date: 'May 2017', url: "https://github.com/alecyuverymuch/GameTheoryOptimization2017/blob/main/The%20Prisoner's%20Dilemma%20Project.pdf" },
  { title: 'Build Your Own Search Engine', date: 'Dec 2016', url: 'https://github.com/alecyuverymuch/byose/blob/master/document/MainFile.pdf' },
]

export const contact: Contact = {
  linkedin: 'https://linkedin.com/in/alec-yu-03a161b6',
  medium: 'https://medium.com/@alecyuverymuch',
  github: 'https://github.com/alecyuverymuch',
}
