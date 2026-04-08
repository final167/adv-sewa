import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { ArrowLeft } from 'lucide-react';
import { NativeHeader } from '@/components/layout/NativeHeader';

export default function TermsAndConditions() {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-background">
      <NativeHeader 
        title="Terms & Conditions" 
        leftAction={
          <Button variant="ghost" size="icon" className="text-primary-foreground" onClick={() => navigate(-1)}>
            <ArrowLeft className="w-5 h-5" />
          </Button>
        }
      />
      <div className="px-4 py-6 max-w-[420px] mx-auto space-y-6">
        <section className="space-y-2">
          <h2 className="text-base font-semibold">1. Platform Role</h2>
          <p className="text-sm text-muted-foreground leading-relaxed">
            Adv Sewa is a facilitator platform that connects advocates with court service providers (clerks). 
            We are <strong>not a law firm</strong> and do not practice law or provide legal advice in any form.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-semibold">2. No Legal Advice</h2>
          <p className="text-sm text-muted-foreground leading-relaxed">
            This platform does not provide legal advice, legal opinions, or legal representation. 
            Any information displayed on the platform is for informational purposes only and should not be 
            construed as legal counsel.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-semibold">3. No Guarantee of Results</h2>
          <p className="text-sm text-muted-foreground leading-relaxed">
            We do not guarantee any legal outcomes, court decisions, or case results. 
            The services facilitated through this platform are executed by independent third-party professionals, 
            and results depend on court procedures and judicial discretion.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-semibold">4. Facilitator Only</h2>
          <p className="text-sm text-muted-foreground leading-relaxed">
            Adv Sewa acts solely as an intermediary to facilitate service requests between advocates and clerks. 
            We do not assume responsibility for the quality, accuracy, or timeliness of services performed by 
            service providers.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-semibold">5. User Responsibility</h2>
          <p className="text-sm text-muted-foreground leading-relaxed">
            Users are responsible for verifying the credentials and work quality of service providers. 
            By using this platform, you acknowledge that you have read, understood, and agreed to these terms.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-semibold">6. Payment Terms</h2>
          <p className="text-sm text-muted-foreground leading-relaxed">
            All payments are processed manually. Payment verification may take 4–8 hours. 
            The platform charges a service commission as displayed during order creation. 
            Refunds, if applicable, will be processed within 24–72 hours.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-semibold">7. Urgent Orders</h2>
          <p className="text-sm text-muted-foreground leading-relaxed">
            Urgent requests are prioritized but not guaranteed due to court procedures and external factors 
            beyond our control.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-semibold">8. Limitation of Liability</h2>
          <p className="text-sm text-muted-foreground leading-relaxed">
            Adv Sewa shall not be held liable for any direct, indirect, incidental, or consequential damages 
            arising from the use of this platform or services facilitated through it.
          </p>
        </section>

        <div className="pt-4 pb-8">
          <p className="text-xs text-muted-foreground text-center">
            Last updated: April 2026
          </p>
        </div>
      </div>
    </div>
  );
}
