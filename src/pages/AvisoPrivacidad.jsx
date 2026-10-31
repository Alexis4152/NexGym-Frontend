import { Link } from 'react-router-dom';
import PaginaLegal from '../components/PaginaLegal.jsx';

// Aviso de privacidad (/aviso-de-privacidad), conforme a la LFPDPPP. Es de la plataforma:
// el mismo aviso aplica a todos los centros que usan NexoraSport. Lo enlazan el pie de
// página, el formulario ARCO y la pantalla de aceptación del primer login.
export default function AvisoPrivacidad() {
  return (
    <PaginaLegal titulo="Aviso de privacidad" actualizado="octubre de 2026">
      <section>
        <h2>Responsable del tratamiento</h2>
        <p>
          Nexora Systems opera NexoraSport, la plataforma de gestión que usan los centros deportivos dados de alta
          en este sistema. Cada centro es responsable de los datos de sus alumnos, clientes y personal que captura
          en su operación diaria; Nexora Systems aloja y procesa esos datos como parte de la plataforma.
        </p>
      </section>

      <section>
        <h2>Datos personales que tratamos</h2>
        <p>Según cómo te relaciones con el centro o con el sistema, podemos tratar:</p>
        <ul>
          <li>Datos de identificación y contacto: nombre, correo electrónico, teléfono y fecha de nacimiento.</li>
          <li>Tu fotografía y el código QR de acceso, para identificarte al registrar tu asistencia.</li>
          <li>El nombre y teléfono de tu contacto de emergencia. Si nos los das, te pedimos avisarle a esa persona.</li>
          <li>Tu historial con el centro: disciplinas, clases, membresías, asistencias, pagos, compras y apartados.</li>
          <li>Si eres instructor: los documentos que el centro registre de ti (por ejemplo, diplomas o certificaciones).</li>
          <li>Si eres personal del centro: los datos de tu cuenta y tu actividad en el sistema (ventas, cortes de caja,
            movimientos que registraste), incluida la fecha en que aceptaste este aviso y los términos de uso.</li>
        </ul>
      </section>

      <section>
        <h2>Datos personales sensibles</h2>
        <p>
          El sistema no te pide datos sensibles (estado de salud, origen étnico, creencias religiosas, afiliación
          política o sindical, preferencia sexual, entre otros). Algunos centros pueden anotar en tus observaciones
          una condición física o lesión que deban tomar en cuenta para tu seguridad al entrenar: si lo hacen, ese dato
          es sensible y el centro debe pedirte tu consentimiento expreso por separado antes de registrarlo.
        </p>
      </section>

      <section>
        <h2>Finalidades del tratamiento</h2>
        <p>Usamos tus datos personales para:</p>
        <ul>
          <li>Inscribirte en el centro y administrar tus membresías, clases y asistencias.</li>
          <li>Identificarte al entrar al centro y contactar a tu contacto de emergencia si hiciera falta.</li>
          <li>Procesar tus pagos, compras y apartados, y enviarte tus tickets y avisos relacionados (por ejemplo, el
            vencimiento de tu membresía o la confirmación de un apartado).</li>
          <li>Si tienes cuenta de personal: administrar tu acceso al sistema y tu actividad dentro de él.</li>
          <li>Atender las solicitudes que nos hagas sobre tus propios datos (derechos ARCO).</li>
          <li>Cumplir con las obligaciones fiscales y contables aplicables a los registros de pagos y ventas.</li>
        </ul>
      </section>

      <section>
        <h2>Derechos ARCO</h2>
        <p>
          Como titular de tus datos personales, tienes derecho a Acceder a ellos, Rectificarlos si están desactualizados
          o son inexactos, Cancelarlos cuando consideres que no se requieren para alguna de las finalidades señaladas, y
          Oponerte a su tratamiento para fines específicos, así como a Revocar el consentimiento que nos hayas dado y a
          Limitar su uso o divulgación. Puedes ejercer cualquiera de estos derechos desde{' '}
          <Link to="/arco">nuestro formulario de solicitudes ARCO</Link>.
        </p>
      </section>

      <section>
        <h2>Menores de edad</h2>
        <p>
          Los centros pueden inscribir a menores de edad. En ese caso, los datos del menor los proporciona y autoriza su
          madre, padre o tutor al inscribirlo, y es esa persona quien ejerce sus derechos ARCO como su representante.
        </p>
      </section>

      <section>
        <h2>Conservación y seguridad</h2>
        <p>
          Conservamos tus datos personales mientras tengas una relación vigente con el centro y, después, durante los
          plazos que exijan las obligaciones fiscales y contables aplicables. Aplicamos medidas de seguridad
          administrativas, técnicas y físicas razonables para protegerlos contra daño, pérdida, alteración, acceso o
          tratamiento no autorizado.
        </p>
      </section>

      <section>
        <h2>Encargados y proveedores</h2>
        <p>
          Para operar la plataforma usamos proveedores que tratan datos personales por nuestra cuenta (encargados), como
          servicios de hospedaje e infraestructura y de envío de correo electrónico (para tus tickets, avisos y respuestas
          a tus solicitudes ARCO). Estos proveedores solo tratan tus datos para prestarnos ese servicio, con las mismas
          obligaciones de confidencialidad y seguridad que nosotros.
        </p>
      </section>

      <section>
        <h2>Transferencias</h2>
        <p>
          No vendemos ni compartimos tus datos personales con terceros ajenos a la operación de la plataforma (más allá
          de los encargados señalados arriba), salvo que una autoridad competente lo requiera conforme a la ley.
        </p>
      </section>

      <section>
        <h2>Cookies y tecnologías similares</h2>
        <p>
          El sistema usa el almacenamiento local del navegador (no cookies de rastreo publicitario) solo para mantener tu
          sesión iniciada, recordar preferencias de la pantalla y guardar tu carrito de la tienda en línea. No usamos esa
          información para hacer perfiles de tu comportamiento ni la compartimos con fines publicitarios.
        </p>
      </section>

      <section>
        <h2>Cómo ejercer tus derechos o presentar dudas</h2>
        <p>
          Además del <Link to="/arco">formulario de solicitudes ARCO</Link>, si tienes cuenta en el sistema puedes
          levantar y dar seguimiento a tus solicitudes desde "Mis solicitudes ARCO" una vez que inicies sesión.
          Cualquier duda sobre este aviso puedes enviarla por el mismo medio.
        </p>
      </section>

      <section>
        <h2>Consentimiento</h2>
        <p>
          Al inscribirte en un centro que usa NexoraSport, hacer un apartado en su tienda en línea o iniciar sesión como
          personal, consientes el tratamiento de tus datos personales conforme a este aviso de privacidad.
        </p>
      </section>

      <section>
        <h2>Cambios a este aviso</h2>
        <p>
          Podemos actualizar este aviso de privacidad. Cualquier cambio relevante se publicará en esta misma página, con
          su fecha de última actualización.
        </p>
      </section>
    </PaginaLegal>
  );
}
