import { useRef } from 'react'
import { Header } from './sections/Header'
import { Hero } from './sections/Hero'
import { ProblemSolution } from './sections/ProblemSolution'
import { Features } from './sections/Features'
import { HowItWorks } from './sections/HowItWorks'
import { Integrations } from './sections/Integrations'
import { OfferComparison } from './sections/OfferComparison'
import { DashboardShowcase } from './sections/DashboardShowcase'
import { PricingTeaser } from './sections/PricingTeaser'
import { FinalCTA } from './sections/FinalCTA'
import { Footer } from './sections/Footer'
import { useLandingReveal } from './hooks/useLandingReveal'
import styles from './LandingPage.module.css'

export function LandingPage() {
  const pageRef = useRef(null)
  useLandingReveal(pageRef)

  return <div className={styles.page} ref={pageRef}>
    <Header />
    <main id="main-content" tabIndex={-1}>
      <Hero />
      <ProblemSolution />
      <Features />
      <HowItWorks />
      <Integrations />
      <OfferComparison />
      <DashboardShowcase />
      <PricingTeaser />
      <FinalCTA />
    </main>
    <Footer />
  </div>
}
