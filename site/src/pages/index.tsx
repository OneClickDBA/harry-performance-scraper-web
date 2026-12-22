import type {ReactNode} from 'react';
import clsx from 'clsx';
import Link from '@docusaurus/Link';
import useBaseUrl from '@docusaurus/useBaseUrl';
import Layout from '@theme/Layout';
import Head from '@docusaurus/Head';
import Heading from '@theme/Heading';
import {
  ArrowRight,
  BookOpen,
  Check,
  Code2,
  HeartHandshake,
  MonitorPlay,
} from 'lucide-react';
import HomepageFeatures from '@site/src/components/HomepageFeatures';

import styles from './index.module.css';

const benefits = [
  {
    title: 'Long-term history',
    description: 'Keep years of performance data with retention policies.',
  },
  {
    title: 'Deep troubleshooting',
    description: 'Correlate waits, SQL, sessions, blocking and more.',
  },
  {
    title: 'Grafana-native alerting',
    description: 'Create alerts directly from Harry’s PostgreSQL data using Grafana’s native alerting support.',
  },
  {
    title: 'Native high availability',
    description: 'Deploy multiple Harry instances with automatic leader election and failover.',
  },
];

function HomepageHeader() {
  const harry = useBaseUrl('/img/harry/harry.png');

  return (
    <header className={styles.heroBanner}>
      <div className={clsx('container', styles.heroGrid)}>
        <div className={styles.heroCopy}>
          <Heading as="h1">Performance Scraper for Oracle Database</Heading>
          <p className={styles.heroEyebrow}>
            Open performance data pipeline for Oracle databases.
          </p>
          <Heading as="h2">Collect once. Investigate from anywhere.</Heading>
          <p className={styles.heroDescription}>
            Open-source performance monitoring for Oracle Database with PostgreSQL and
            Grafana. Preserve SQL statistics, sessions, waits, and blocking
            history to investigate incidents after they happen.
          </p>
          <div className={styles.heroActions}>
            <a
              className={styles.demoAction}
              href="https://demo.harryperformance.com"
              target="_blank"
              rel="noopener noreferrer">
              <MonitorPlay size={18} aria-hidden="true" />
              Explore the live demo
            </a>
            <a
              className={styles.secondaryAction}
              href="https://github.com/OneClickDBA/harry-performance-scraper"
              target="_blank"
              rel="noopener noreferrer">
              <Code2 size={18} aria-hidden="true" />
              View on GitHub
            </a>
            <Link className={styles.primaryAction} to="/docs/intro">
              <BookOpen size={18} aria-hidden="true" />
              Read the documentation
            </Link>
          </div>
        </div>

        <figure className={styles.heroVisual}>
          <img
            src={harry}
            alt="Mascot of Harry - Performance Scraper for Oracle Database"
          />
          <figcaption className={styles.heroMascotName}>
            <strong>Harry</strong>
            <span>The Performance Scraper</span>
          </figcaption>
        </figure>

        <ul className={styles.benefitList}>
          {benefits.map(({title, description}) => (
            <li key={title}>
              <span className={styles.checkIcon}>
                <Check size={15} aria-hidden="true" />
              </span>
              <div>
                <strong>{title}</strong>
                <span>{description}</span>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </header>
  );
}

function Connector({direction, label}: {direction: 'left' | 'right'; label: string}) {
  return (
    <div
      className={clsx(
        styles.connector,
        direction === 'left' ? styles.connectorLeft : styles.connectorRight,
      )}>
      <span>{label}</span>
      <i aria-hidden="true" />
    </div>
  );
}

function ArchitectureDiagram() {
  const harry = useBaseUrl('/img/harry/harry.png');
  const oracleLogo = useBaseUrl('/img/architecture/oracle.svg');
  const postgresqlLogo = useBaseUrl('/img/architecture/postgresql.png');
  const grafanaLogo = useBaseUrl('/img/architecture/grafana.svg');
  const dashboard = useBaseUrl('/img/screenshots/DAH.png');

  return (
    <section className={styles.architecture}>
      <div className="container">
        <span className={styles.sectionLabel}>Open performance data pipeline</span>
        <div className={styles.architectureGrid}>
          <div
            className={styles.pipeline}
            role="img"
            aria-label="The scraper collects performance data from Oracle Database, persists it to PostgreSQL, and makes it available to Grafana dashboards and direct SQL queries.">
            <div className={styles.systemNode}>
              <img className={styles.oracleLogo} src={oracleLogo} alt="Oracle" />
              <strong>Oracle Database</strong>
              <small>Performance source</small>
            </div>

            <Connector direction="left" label="Collects" />

            <div className={clsx(styles.systemNode, styles.scraperNode)}>
              <img src={harry} alt="" />
              <strong>Harry Scraper</strong>
              <small>Scheduled collection</small>
            </div>

            <Connector direction="right" label="Persists" />

            <div className={styles.systemNode}>
              <img
                className={styles.postgresqlLogo}
                src={postgresqlLogo}
                alt="PostgreSQL"
              />
              <strong>PostgreSQL</strong>
              <small>Performance repository</small>
            </div>

            <Connector direction="left" label="Queries" />

            <div className={styles.consumers}>
              <div className={styles.consumerNode}>
                <img src={grafanaLogo} alt="Grafana" />
                <div>
                  <strong>Grafana</strong>
                  <small>Dashboards</small>
                </div>
              </div>
              <div className={styles.consumerNode}>
                <span className={styles.sqlMark} aria-hidden="true">SQL</span>
                <div>
                  <strong>Direct queries</strong>
                  <small>SQL analysis</small>
                </div>
              </div>
            </div>
          </div>

          <a
            className={styles.dashboardPreviewLink}
            href="https://demo.harryperformance.com"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Open the Harry live Grafana demo">
            <figure className={styles.dashboardPreview}>
              <img
                src={dashboard}
                alt="Grafana Database Activity History dashboard powered by scraper data"
              />
              <figcaption>Open the live Grafana demo</figcaption>
            </figure>
          </a>
        </div>
        <p className="margin-top--md margin-bottom--none">
          <Link to="/docs/getting-started/live-demo">
            Explore the dashboards and investigations in Harry's live demo for Oracle Database
          </Link>
        </p>
      </div>
    </section>
  );
}

function DocumentationCta() {
  const harry = useBaseUrl('/img/harry/harry.png');

  return (
    <section className={styles.ctaSection}>
      <div className={clsx('container', styles.ctaContainer)}>
        <img src={harry} alt="" />
        <div className={styles.ctaCopy}>
          <Heading as="h2">Ready to start digging?</Heading>
          <p>Get started in minutes and build your performance history.</p>
        </div>
        <Link className={styles.ctaLink} to="/docs/intro">
          See all documentation
          <ArrowRight size={16} aria-hidden="true" />
        </Link>
        <Link className={styles.ctaButton} to="/docs/getting-started/basics">
          View quickstart guide
          <ArrowRight size={18} aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}

const investigationGuides = [
  {
    title: 'Explore workload history',
    description:
      'See how session sampling preserves database activity for later investigation, without querying ASH.',
    to: '/use-cases/workload-visibility-without-ash',
  },
  {
    title: 'Follow a spike to its SQL',
    description:
      'Move from a change in database activity to the responsible SQL, execution statistics, and captured plan.',
    to: '/use-cases/from-spike-to-sql',
  },
  {
    title: 'Detect stale collection',
    description:
      'Understand how Harry exposes ingestion failures before missing performance history becomes an investigation problem.',
    to: '/use-cases/harry-monitoring-and-alerting',
  },
];

function InvestigationGuides() {
  return (
    <section className={styles.investigations} aria-labelledby="investigation-heading">
      <div className="container">
        <Heading as="h2" id="investigation-heading">Investigate with Harry</Heading>
        <p className={styles.investigationIntro}>
          Follow practical workflows using Harry's collected performance history.
        </p>
        <div className={styles.investigationGrid}>
          {investigationGuides.map(({title, description, to}) => (
            <article className={styles.investigationCard} key={to}>
              <Heading as="h3">
                <Link to={to}>
                  {title}
                  <ArrowRight size={18} aria-hidden="true" />
                </Link>
              </Heading>
              <p>{description}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

function SponsorCta() {
  return (
    <section className={styles.supportSection}>
      <div className={clsx('container', styles.supportContainer)}>
        <span className={styles.supportIcon} aria-hidden="true">
          <HeartHandshake size={30} />
        </span>
        <div className={styles.supportCopy}>
          <Heading as="h2">Support independent development</Heading>
          <p>
            Donations, sponsored features, testing, and contributions help
            Harry continue to grow as an open-source project.
          </p>
        </div>
        <Link className={styles.supportButton} to="/sponsor">
          See ways to support Harry
          <ArrowRight size={18} aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}

export default function Home(): ReactNode {
  return (
    <Layout
      title="Harry - Performance Scraper for Oracle Database"
      description="Harry provides open-source performance monitoring for Oracle Database using PostgreSQL and Grafana. Investigate SQL, waits, sessions, and blocking history.">
      <Head>
        <title>Harry - Performance Scraper for Oracle Database</title>
        <meta property="og:title" content="Harry - Performance Scraper for Oracle Database" />
        <meta property="og:site_name" content="Harry" />
        <script type="application/ld+json">
          {JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'WebSite',
            name: 'Harry',
            alternateName: 'Harry Performance Scraper for Oracle Database',
            url: 'https://harryperformance.com/',
          })}
        </script>
      </Head>
      <HomepageHeader />
      <main>
        <ArchitectureDiagram />
        <InvestigationGuides />
        <HomepageFeatures />
        <SponsorCta />
        <DocumentationCta />
      </main>
    </Layout>
  );
}
