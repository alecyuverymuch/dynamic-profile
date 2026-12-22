import type {
  Certification,
  Contact,
  Institution,
  Post,
  Project,
  SkillGroup,
} from './types'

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
    bullets: [
      'Led development teams of up to 12 engineers across client and internal agentic AI engagements',
      'Worked on projects that secured contracts worth $20M+',
      'Built golden-dataset regression evals: curated baseline sample data with expected outputs into an eval library, ran it automatically as a regression suite, and used analysis agents to determine the root cause of output differences',
      'Implemented guardrails including custom hooks for role-based access control (RBAC) and a custom anti-jailbreak architecture',
      'Client tech stacks varied by engagement: React/TypeScript, Python (Django, Flask, FastAPI), Java (Spring Boot); Azure, GCP and AWS; OpenAI and Anthropic models; vector databases; Snowflake and Databricks',
      'Built with the Claude Agent SDK and MCP, and developed Claude skills and plugins',
      'Operated as an AI engineering and AI SDLC SME, running client workshops on AI fundamentals including prompt engineering, RAG, agents, context engineering, agentic evals, the AI SDLC, knowledge graphs and ontologies, teaching durable knowledge so client teams could develop their own practices rather than relying on playbooks that phase out within 6 months',
    ],
    engagements: [
      {
        id: 'credit-application',
        title: 'Unified Credit Application',
        kind: 'client',
        domain: 'credit and loan approval',
        bullets: [
          'Served as AI development SME for client developer teams, providing customized guidance on context engineering strategies and AI-driven ways of working',
          'Led workshops and pair-programming sessions on spec-driven development, AI skill development, and the AI SDLC',
          'Guided client developers in applying AI development workflows within their teams',
          'Joined the client development team to build and test alongside them to help meet deadlines',
        ],
      },
      {
        id: 'underwriting',
        title: 'Intelligent Financial Underwriting',
        kind: 'client',
        bullets: [
          'Architected and implemented ingestion pipelines and agentic workflows for document analysis and processing of loan application documents, cutting underwriting time from 2 weeks to within a day at 98% accuracy',
          'First client project built fully with AI-assisted ("vibe") coding',
          'Took ownership of deployment into the client environment to ensure timely delivery on the project timeline',
        ],
      },
      {
        id: 'invoice-to-pay',
        title: 'Agentic Invoice to Pay',
        kind: 'client',
        domain: 'invoicing for financial operations',
        bullets: [
          'Developed an agent-based solution for extracting, processing and validating invoices from various sources and in different languages into a unified pipeline, handling over 100,000 invoices per year',
          'Participated in the design phase for technical architecture and agent-tree workflows',
          'Implemented agentic logic according to the design and led feature development as requirements evolved',
          'Led the development team in deploying into the client environment',
        ],
      },
      {
        id: 'jumpstarter',
        title: 'Accenture Jumpstarter Transformation',
        kind: 'internal',
        bullets: [
          'Worked with multiple development teams to refine 60+ internal jumpstarter codebases into a common agentic framework, then compressed each solution\'s requirements and architecture into its own Claude skill so the entire jumpstarter solution could be generated from scratch on demand, enabling custom, language- and stack-agnostic software to be deployed for clients from day one through full AI automation instead of refactoring and maintaining an existing codebase per client',
          'Designed automated tooling to convert varied orchestration logic into LangGraph',
          'Implemented AI-based automated testing and validation to ensure correctness',
          'Explored Claude Code tooling and features in depth; guided team members in AI development and context engineering principles',
        ],
      },
      {
        id: 'ciso-agent',
        title: 'CISO Security Testing Agent',
        kind: 'internal',
        domain: 'cybersecurity systems and processes',
        bullets: [
          'Working with SMEs, designed and implemented an AI agent-based security and vulnerability testing application',
          'Led system design and development to produce a PoC shared with clients to demonstrate company capabilities',
          'Optimized the solution through feedback loops established with SMEs',
        ],
      },
      {
        id: 'mortgage',
        title: 'AI Mortgage Solution',
        kind: 'client',
        domain: 'mortgage processing',
        bullets: [
          'Worked on a Knowledge Orchestration Application for mortgage use cases',
          'Designed the technical architecture enabling the core features and agent workflows of the use case',
          'Led the development team to produce quality solutions, meet established deadlines, and deliver client value',
          'Established a feedback loop with users and SMEs to improve the product\'s quality of life',
          'Took on greater responsibility through leadership roles and management-level tasks',
        ],
      },
      {
        id: 'contracts',
        title: 'Intelligent Contracts Solution',
        kind: 'client',
        domain: 'business contracts',
        bullets: [
          'As part of the development team, worked closely with other developers to ensure timely delivery of an AI-based solution for contract analysis',
          'Established a feedback cycle with the client and continually fine-tuned the solution so AI outputs matched the client\'s needs',
        ],
      },
      {
        id: 'ontology',
        title: 'Automated Ontology Architect',
        kind: 'internal',
        bullets: [
          'Provided technical expertise on AI tooling platforms and AI development strategies for a solution automating construction of an enterprise-level ontology from an ingestion pipeline',
          'Participated in initial system design and use-case development',
          'Assisted in technical architecture and synthetic data generation',
          'Implemented the initial jumpstarter code and framework used for the PoC',
        ],
      },
      {
        id: 'auto-knowledge-center',
        title: 'Automotive Industry AI Knowledge Center',
        kind: 'client',
        bullets: [
          'Worked closely with the client and development team to build a high-quality knowledge solution',
          'Proactively led the team to refine the solution to production-level capabilities and documented all architectural changes',
          'Led the effort to deploy the solution into the client environment',
          'Took charge of investigating alternative architectures to accommodate potential shifts in cloud providers',
          'Established a feedback loop with the client to keep goals aligned',
          'Use cases included automotive marketing and tariff analysis',
        ],
      },
      {
        id: 'omniverse-twin',
        title: 'Omniverse Digital Twin',
        kind: 'internal',
        bullets: [
          'Mapped NVIDIA Omniverse\'s capabilities through NVIDIA\'s training library and user guides, and investigated features and tools usable in a digital twin solution',
          'Experimented with architecting solutions around Omniverse',
          'Developed 3D assets, created a warehouse scene, implemented simulation programming, built extensions, and integrated AI models',
          'Built a proof-of-concept digital twin, then documented findings, a capability analysis of the tool, and a comparison against competitors for the team',
        ],
      },
    ],
  },
  {
    id: 'troutwood',
    name: 'Troutwood',
    kind: 'work',
    role: 'Team Lead / Project Manager / Software Engineer',
    location: 'Pittsburgh, PA',
    dates: 'Jan 2022 - Dec 2022',
    logo: '/logos/troutwood.svg',
    bullets: [
      'Developed a React Native personal finance application (Troutwood Pro — Cloud Financial Model) with a Python back end deployed on AWS infrastructure',
      'Led a team of 4 other developers to plan, architect, and develop the mobile application from scratch based on requirements from the client, fintech start-up Troutwood',
      'Facilitated team activities in requirements gathering, software architecture, code construction, risk management, and quality assurance as Project Manager',
      'Coached the development team on self-management and guided the team in producing client value as Scrum Master',
    ],
  },
  {
    id: 'jci',
    name: 'Johnson Controls Inc.',
    kind: 'work',
    role: 'Software Engineer',
    location: 'Milwaukee, WI',
    dates: 'May 2017 - Aug 2021',
    logo: '/logos/jci.svg',
    bullets: [
      'Metasys on Engine: Developed .NET services communicating and processing data between building management systems and equipment data controllers for Johnson Controls\' flagship product, the Metasys Building Automation System',
      'Hitachi Air Cloud Pro/Home: Engineered an IoT Hub for a cross-platform web application for monitoring and controlling HVAC systems using .NET',
      'Hitachi Air Cloud Pro/Home: Implemented weather data collection and sensor data streaming services leveraging multiple Azure cloud infrastructure resources',
      'Advanced Development, VRF Calculation Platform: Developed a proof-of-concept model-predictive control web application for optimizing Variable Refrigerant Flow systems in .NET',
      'Advanced Development, VRF Calculation Platform: Deployed a cloud-based IoT data platform for managing building data in back-end data processing services',
      'Advanced Development, Metasys Modernization: Implemented a proof-of-concept architectural redesign of a monolithic legacy product into microservices',
      'Advanced Development, Metasys Modernization: Investigated risk, security, resource and performance impacts of the redesign and researched new technologies for architectural optimization',
      'Advanced Development (internship), Central Plant Optimization: Developed a .NET web application running model-predictive control software for energy plant management and optimization',
    ],
  },
  {
    id: 'cmu',
    name: 'Carnegie Mellon University',
    kind: 'education',
    role: 'Master of Software Engineering, Institute for Software Research',
    location: 'Pittsburgh, PA',
    dates: 'Aug 2021 - Dec 2022',
    logo: '/logos/cmu.svg',
    bullets: [
      'Relevant coursework: Applied Machine Learning, Applied Deep Learning, Software Architectures, Software Project Management, Agile Methods, DevOps: Engineering for Deployment and Operations, Quality Assurance, Quality Management, Requirements for Information Systems, Negotiations for Software Leaders, Cryptocurrency, Blockchain and Applications, Programming Quantum Computers',
    ],
  },
  {
    id: 'uw',
    name: 'University of Wisconsin - Madison',
    kind: 'education',
    role: 'B.S. Computer Science, Minor in Mathematics',
    location: 'Madison, WI',
    dates: 'Aug 2014 - May 2018',
    logo: '/logos/uw.svg',
    bullets: [
      'Relevant coursework: Artificial Intelligence, Theory and Application of Pattern Recognition, Algorithms, Database Management Systems, Operating Systems, Cryptography',
    ],
  },
]

export const skills: SkillGroup[] = [
  {
    label: 'AI / LLM',
    items: [
      'Agentic AI and multi-agent workflows',
      'Golden-dataset regression evals',
      'Guardrails (RBAC hooks, anti-jailbreak)',
      'Context engineering',
      'LangGraph',
      'MCP',
      'Claude Agent SDK',
      'Claude skill and plugin development',
      'Spec-driven development',
      'Claude Code',
      'Cursor',
      'OpenAI and Anthropic models',
      'Vector databases',
      'Document ingestion pipelines',
      'AI-based automated testing and validation',
      'Synthetic data generation',
    ],
  },
  { label: 'Languages', items: ['Python', 'TypeScript', 'Java', 'C#', 'C++', 'PowerShell', 'Bash'] },
  {
    label: 'Frameworks',
    items: ['React', 'React Native', 'Angular', 'Django', 'Flask', 'FastAPI', 'Spring Boot', '.NET'],
  },
  { label: 'Cloud & Data', items: ['Azure', 'GCP', 'AWS', 'Snowflake', 'Databricks'] },
  {
    label: 'Practices',
    items: [
      'Software architecture',
      'CI/CD and DevOps',
      'Agile/Scrum',
      'AI SDLC',
      'Risk and security assessment',
      'Client workshops and technical coaching',
    ],
  },
  { label: 'Spoken languages', items: ['English (native)', 'Mandarin (conversational)'] },
]

export const certifications: Certification[] = [
  { name: 'Titanium AI Engineer', issuer: 'AI Aspire', dates: 'Jul 2026 - Jun 2027' },
  { name: 'Claude Certified Architect – Foundations', issuer: 'Anthropic', dates: 'Apr 2026 - Oct 2026' },
]

export const projects: Project[] = [
  {
    title: 'An Investigation into Proof-of-Stake Centralization Trends',
    context: 'CMU: Crypto, Blockchains and Applications',
    dates: 'Aug 2021 - Dec 2021',
    description:
      'Developed agent-based modeling in Python to simulate Proof-of-Stake protocols and investigate trends in wealth centralization; theorized and modeled protocols to mitigate centralization factors',
  },
  {
    title: 'Squirelfeed',
    context: 'gBeta startup, Madison, WI',
    dates: 'Mar 2016 - Oct 2016',
    description:
      'Led development of a web store connecting local chefs and small businesses to students on UW-Madison\'s campus; built with Ruby on Rails',
  },
]

export const posts: Post[] = [
  {
    title: 'The Evolving Landscape of AI Coding',
    url: 'https://medium.com/@alecyuverymuch/the-evolving-landscape-of-ai-coding-7ee55fb57940',
  },
  {
    title: 'Sycophancy: Limits of LLM-as-Judge',
    url: 'https://medium.com/@alecyuverymuch/sycophancy-limits-of-llm-as-judge-7838f5a9a9e6',
  },
  {
    title: 'AI-Assisted Coding: The New Abstraction Layer',
    url: 'https://medium.com/@alecyuverymuch/ai-assisted-coding-the-new-abstraction-layer-5f6b247c556e',
  },
]

export const contact: Contact = {
  phone: '+1-414-915-9858',
  email: 'alecxisxhere@gmail.com',
  linkedin: 'https://linkedin.com/in/alec-yu-03a161b6',
  medium: 'https://medium.com/@alecyuverymuch',
  resumePdf: '/resume/alec-yu-resume.pdf',
}
