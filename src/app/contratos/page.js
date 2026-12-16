import { redirect } from 'next/navigation';
import { getAppSession } from '@/lib/session';
import { puedeHacerContratos } from '@/lib/usuarios';
import SeccionNueva from '@/components/SeccionNueva';
import Contratos from '@/components/contratos/Contratos';

export const dynamic = 'force-dynamic';

export default async function PaginaContratos() {
  const session = await getAppSession();
  if (!session) redirect('/');
  if (!(await puedeHacerContratos(session.user))) redirect('/dashboard');
  return (
    <SeccionNueva tituloClave="ct_title" ancho>
      <Contratos />
    </SeccionNueva>
  );
}
