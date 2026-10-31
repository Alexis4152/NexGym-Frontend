import { Link } from 'react-router-dom';
import PaginaLegal from '../components/PaginaLegal.jsx';

// Términos y condiciones (/terminos): reglas generales de uso del sistema y de la tienda
// en línea de los centros. Es de la plataforma, igual para todos los centros.
export default function TerminosCondiciones() {
  return (
    <PaginaLegal titulo="Términos y condiciones" actualizado="octubre de 2026">
      <section>
        <h2>Aceptación de estos términos</h2>
        <p>
          Al usar la tienda en línea de un centro, iniciar sesión en el sistema o enviarnos cualquier formulario de este
          sitio (apartado, solicitud ARCO, etc.), aceptas estos términos y condiciones. Si no estás de acuerdo con alguno
          de ellos, no debes usar el sistema ni la tienda en línea.
        </p>
      </section>

      <section>
        <h2>Sobre la tienda en línea y los apartados</h2>
        <p>
          Cada centro que usa NexoraSport puede habilitar una tienda en línea para apartar productos o planes. Solicitar
          un apartado no es una compra ni una reservación garantizada: el centro revisa cada solicitud y la confirma según
          la disponibilidad real al momento de atenderla. Un apartado confirmado tiene un plazo para recogerlo y pagarlo;
          si vence, se libera.
        </p>
      </section>

      <section>
        <h2>Precios, membresías y disponibilidad</h2>
        <p>
          Los precios, planes, membresías, horarios de clases y existencias los define y actualiza cada centro por su
          cuenta, y pueden cambiar sin previo aviso. Las condiciones de cada membresía (vigencia, clases incluidas,
          cancelaciones o reembolsos) las fija el centro donde te inscribes.
        </p>
      </section>

      <section>
        <h2>Tu información</h2>
        <p>
          Los datos que compartes con el centro o en la tienda en línea se usan para lo que se describe en nuestro{' '}
          <Link to="/aviso-de-privacidad">aviso de privacidad</Link>. Si quieres ejercer algún derecho sobre ellos, usa
          nuestro <Link to="/arco">formulario de derechos ARCO</Link>.
        </p>
      </section>

      <section>
        <h2>Cuentas de personal del centro</h2>
        <p>
          Si tienes una cuenta de acceso al sistema (recepción, instructor, encargado, dueño, etc.), eres responsable de
          mantener tu contraseña en secreto y de toda la actividad hecha con tu cuenta. Avisa a tu administrador de
          inmediato si sospechas que alguien más tiene acceso a ella. En tu primer inicio de sesión se te pedirá aceptar
          estos términos y el aviso de privacidad y, en su caso, elegir una contraseña propia.
        </p>
      </section>

      <section>
        <h2>Uso permitido</h2>
        <p>
          Te comprometes a usar el sistema y la tienda en línea de forma lícita: no intentar vulnerar su seguridad, entrar
          a cuentas o datos que no te pertenecen, automatizar solicitudes de forma abusiva, ni usar la información que
          obtengas para fines distintos a los de tu relación con el centro.
        </p>
      </section>

      <section>
        <h2>Propiedad intelectual</h2>
        <p>
          El software, diseño, marca y contenidos propios de la plataforma (no el catálogo ni la información que cada
          centro carga) son propiedad de Nexora Systems o de sus licenciantes. Estos términos no te otorgan ninguna
          licencia sobre ellos más allá de usar el sistema como se describe aquí.
        </p>
      </section>

      <section>
        <h2>Disponibilidad del servicio y limitación de responsabilidad</h2>
        <p>
          Hacemos un esfuerzo razonable para que el sistema esté disponible, pero no garantizamos que esté libre de
          interrupciones o errores en todo momento. El servicio se ofrece "tal cual"; en la medida que permita la ley,
          Nexora Systems no es responsable de daños indirectos derivados de su uso, ni de las decisiones que corresponden
          únicamente a cada centro (precios, membresías, clases, confirmación de apartados).
        </p>
      </section>

      <section>
        <h2>Legislación aplicable</h2>
        <p>
          Estos términos se rigen por las leyes aplicables en México, incluida la Ley Federal de Protección de Datos
          Personales en Posesión de los Particulares (LFPDPPP) en lo que toca al tratamiento de tus datos personales.
        </p>
      </section>

      <section>
        <h2>Cambios a estos términos</h2>
        <p>
          Podemos actualizar estos términos. Cualquier cambio relevante se publicará en esta misma página, con su fecha de
          última actualización.
        </p>
      </section>
    </PaginaLegal>
  );
}
