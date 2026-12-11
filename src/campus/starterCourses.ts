import type { CourseCategory, CourseLevel } from './types';

export interface StarterLessonSeed {
  id: string;
  order: number;
  title: string;
  moduleTitle: string;
  durationMinutes: number;
  content: string;
  videoUrl: string;
  quizQuestion: string;
  quizOptions: string[];
  quizCorrectIndex: number;
}

export interface StarterCourseSeed {
  id: string;
  title: string;
  slug: string;
  category: CourseCategory;
  level: CourseLevel;
  duration: string;
  instructorName: string;
  priceLabel: string;
  summary: string;
  description: string;
  coverImage: string;
  isPublished: boolean;
  lessons: StarterLessonSeed[];
}

export const STARTER_COURSES: StarterCourseSeed[] = [
  {
    id: 'herramientas-digitales-productividad',
    title: 'Herramientas Digitales y Productividad en la Nube',
    slug: 'herramientas-digitales-productividad',
    category: 'Tecnología',
    level: 'Básico',
    duration: '24 horas',
    instructorName: 'Ing. Camila Morales',
    priceLabel: 'Beca ULEP',
    summary:
      'Domina hojas de cálculo, documentos colaborativos, automatización básica y seguridad digital para el entorno laboral moderno.',
    description:
      'Este programa práctico prepara a estudiantes y profesionales en el manejo estratégico de herramientas ofimáticas en la nube, organización de proyectos, análisis de datos en hojas de cálculo y buenas prácticas de ciberseguridad cotidiana. Al finalizar, podrás optimizar procesos administrativos y colaborar eficazmente con equipos remotos.',
    coverImage: '/assets/media/curso-herramientas-digitales.jpg',
    isPublished: true,
    lessons: [
      {
        id: 'lec-01',
        order: 1,
        moduleTitle: 'Módulo 1 · Ecosistema Digital',
        title: 'Organización de archivos y trabajo colaborativo en la nube',
        durationMinutes: 35,
        content:
          'El trabajo colaborativo en la nube permite centralizar documentos, controlar versiones y reducir errores por duplicidad de archivos.\n\nObjetivos clave de esta sesión:\n1. Diseñar una arquitectura de carpetas por área, proyecto y año (ej. 2026_Proyectos_Nombre).\n2. Configurar permisos de acceso diferenciados: Lector, Comentador y Editor.\n3. Utilizar el historial de versiones para auditar cambios y recuperar borradores anteriores sin perder información.\n\nActividad práctica recomendada: Crea una estructura de 3 niveles para tus estudios del campus y aplica una convención de nombres con fecha en formato AAAA-MM-DD.',
        videoUrl: '',
        quizQuestion:
          '¿Cuál es la principal ventaja de usar permisos de "Comentador" en un documento compartido?',
        quizOptions: [
          'Permite sugerir ajustes sin alterar directamente el texto original.',
          'Permite eliminar el archivo definitivamente de la nube.',
          'Bloquea la lectura del documento a todos los participantes.',
          'Convierte automáticamente el archivo en una hoja de cálculo.',
        ],
        quizCorrectIndex: 0,
      },
      {
        id: 'lec-02',
        order: 2,
        moduleTitle: 'Módulo 2 · Análisis de Datos',
        title: 'Fórmulas esenciales, filtros dinámicos y tableros claros',
        durationMinutes: 45,
        content:
          'Las hojas de cálculo son la base de la toma de decisiones operativas en cualquier organización.\n\nConceptos fundamentales:\n- Referencias relativas y absolutas ($A$1) para replicar cálculos sin errores.\n- Funciones condicionales: SI, SUMAR.SI y CONTAR.SI para segmentar indicadores por categoría o fecha.\n- Validación de datos mediante listas desplegables para estandarizar registros y evitar errores tipográficos.\n- Tablas dinámicas para resumir cientos de registros en menos de un minuto.\n\nRecomendación: Separa siempre la pestaña de "Datos Crudos" de la pestaña de "Resumen Ejecutivo".',
        videoUrl: '',
        quizQuestion:
          '¿Para qué sirve fijar una celda con el signo $ (ejemplo: $B$2) en una fórmula?',
        quizOptions: [
          'Para formatear el número como moneda colombiana.',
          'Para mantener fija la referencia de esa celda al copiar la fórmula.',
          'Para ocultar el valor de la celda ante otros usuarios.',
          'Para redondear automáticamente el resultado al entero superior.',
        ],
        quizCorrectIndex: 1,
      },
      {
        id: 'lec-03',
        order: 3,
        moduleTitle: 'Módulo 3 · Seguridad Digital',
        title: 'Protección de cuentas, contraseñas robustas y prevención de phishing',
        durationMinutes: 30,
        content:
          'La seguridad de la información comienza con hábitos diarios consistentes.\n\nPilares de protección personal e institucional:\n1. Verificación en dos pasos (2FA) activada en correo electrónico y plataformas académicas.\n2. Uso de frases de contraseña únicas de mínimo 12 caracteres por servicio.\n3. Identificación de correos fraudulentos (phishing): revisar siempre el dominio real del remitente, desconfiar de urgencias artificiales y nunca ingresar credenciales desde enlaces no verificados.\n4. Respaldos periódicos bajo la regla 3-2-1.',
        videoUrl: '',
        quizQuestion:
          '¿Cuál es la medida más efectiva para impedir accesos no autorizados incluso si alguien conoce tu contraseña?',
        quizOptions: [
          'Cambiar el fondo de pantalla del navegador.',
          'Activar la verificación en dos pasos (2FA).',
          'Escribir la contraseña en un archivo de texto en el escritorio.',
          'Usar la misma clave en todas las plataformas.',
        ],
        quizCorrectIndex: 1,
      },
    ],
  },
  {
    id: 'gestion-administrativa-financiera',
    title: 'Gestión Administrativa y Control Financiero Básico',
    slug: 'gestion-administrativa-financiera',
    category: 'Gestión',
    level: 'Intermedio',
    duration: '32 horas',
    instructorName: 'Mg. Andrés Felipe Rojas',
    priceLabel: 'Gratuito',
    summary:
      'Aprende a estructurar presupuestos, flujo de caja, indicadores administrativos y control documental para organizaciones.',
    description:
      'Orientado a coordinadores, asistentes administrativos y líderes comunitarios que buscan profesionalizar la gestión interna. El curso abarca planeación operativa, control presupuestal, lectura de flujo de caja y seguimiento por indicadores clave de desempeño (KPIs).',
    coverImage: '/assets/media/curso-gestion-admin.jpg',
    isPublished: true,
    lessons: [
      {
        id: 'lec-01',
        order: 1,
        moduleTitle: 'Módulo 1 · Planeación',
        title: 'Ciclo administrativo PHVA aplicado a proyectos reales',
        durationMinutes: 40,
        content:
          'El ciclo Planear-Hacer-Verificar-Actuar (PHVA) permite ordenar cualquier proceso administrativo con mejora continua.\n\n- Planear: Definir objetivos medibles, responsables, cronograma y presupuesto.\n- Hacer: Ejecutar las actividades documentando evidencias y novedades.\n- Verificar: Contrastar el avance real frente a lo presupuestado mediante indicadores.\n- Actuar: Implementar acciones correctivas y estandarizar aprendizajes.\n\nUn proceso bien documentado reduce la dependencia de personas individuales y garantiza continuidad operativa.',
        videoUrl: '',
        quizQuestion:
          '¿En qué fase del ciclo PHVA se comparan los resultados obtenidos frente a las metas planeadas?',
        quizOptions: ['Planear', 'Hacer', 'Verificar', 'Actuar'],
        quizCorrectIndex: 2,
      },
      {
        id: 'lec-02',
        order: 2,
        moduleTitle: 'Módulo 2 · Finanzas Operativas',
        title: 'Construcción de flujo de caja y control de costos fijos',
        durationMinutes: 50,
        content:
          'El flujo de caja registra las entradas y salidas reales de dinero en un periodo determinado, permitiendo anticipar déficits de liquidez.\n\nElementos esenciales:\n1. Saldo inicial de caja y bancos.\n2. Ingresos operativos recaudados efectivamente en el mes.\n3. Egresos fijos (arriendo, nómina, servicios) vs. egresos variables (insumos, comisiones).\n4. Saldo neto mensual y fondo de reserva sugerido de al menos 2 meses de operación.\n\nRecuerda: una organización puede ser rentable en papel, pero detenerse si descuida su liquidez mensual.',
        videoUrl: '',
        quizQuestion:
          '¿Qué refleja principalmente el flujo de caja de una organización?',
        quizOptions: [
          'El número de seguidores en redes sociales.',
          'Las entradas y salidas reales de efectivo en un periodo.',
          'El inventario físico de mobiliario de oficina.',
          'El organigrama jerárquico de los cargos directivos.',
        ],
        quizCorrectIndex: 1,
      },
      {
        id: 'lec-03',
        order: 3,
        moduleTitle: 'Módulo 3 · Indicadores',
        title: 'Diseño de tablero de indicadores administrativos (KPIs)',
        durationMinutes: 35,
        content:
          'Lo que no se mide con claridad no se puede mejorar con criterio.\n\nCriterios para un buen indicador:\n- Pertinente: conectado directamente con una meta del área.\n- Medible: cuenta con una fórmula transparente y fuente de datos verificable.\n- Periódico: se revisa con una frecuencia definida (semanal o mensual).\n\nEjemplos prácticos: porcentaje de ejecución presupuestal, tiempo promedio de respuesta a solicitudes y tasa de cumplimiento de entregas.',
        videoUrl: '',
        quizQuestion:
          '¿Qué condición es indispensable para que un indicador de gestión sea confiable?',
        quizOptions: [
          'Tener una fórmula clara y una fuente de datos verificable.',
          'Cambiar su cálculo cada semana según la percepción del equipo.',
          'Ocultar los resultados cuando estén por debajo de la meta.',
          'Usar únicamente porcentajes sin registrar cantidades reales.',
        ],
        quizCorrectIndex: 0,
      },
    ],
  },
  {
    id: 'emprendimiento-modelos-negocio',
    title: 'Emprendimiento y Diseño de Modelos de Negocio',
    slug: 'emprendimiento-modelos-negocio',
    category: 'Emprendimiento',
    level: 'Básico',
    duration: '28 horas',
    instructorName: 'Esp. Laura Sofía Valencia',
    priceLabel: 'Beca ULEP',
    summary:
      'Convierte una idea en una propuesta de valor validada mediante Lean Canvas, cálculo de precios y estrategias comerciales.',
    description:
      'Dirigido a emprendedores y unidades productivas regionales que desean estructurar su modelo de negocio con rigor. Aprenderás a identificar segmentos de clientes, validar soluciones con mínima inversión, fijar precios rentables y presentar tu proyecto ante aliados.',
    coverImage: '/assets/media/curso-emprendimiento.jpg',
    isPublished: true,
    lessons: [
      {
        id: 'lec-01',
        order: 1,
        moduleTitle: 'Módulo 1 · Propuesta de Valor',
        title: 'Identificación del problema real y perfil del cliente ideal',
        durationMinutes: 40,
        content:
          'Todo emprendimiento sostenible nace resolviendo una necesidad concreta y frecuente.\n\nPasos para validar tu punto de partida:\n1. Entrevista al menos a 10 clientes potenciales enfocándote en sus dificultades actuales, no en venderles tu idea.\n2. Define claramente qué tarea intentan resolver, qué frustraciones enfrentan y qué beneficio valoran más.\n3. Redacta tu propuesta de valor en una sola oración: "Ayudamos a [cliente] a lograr [beneficio] mediante [solución diferenciadora]".',
        videoUrl: '',
        quizQuestion:
          '¿Cuál es el error más común al entrevistar clientes potenciales por primera vez?',
        quizOptions: [
          'Escuchar sus problemas actuales con atención.',
          'Intentar convencerlos de que nuestra idea es buena en lugar de indagar sus necesidades.',
          'Tomar notas de sus objeciones reales.',
          'Preguntar cuánto pagan hoy por alternativas existentes.',
        ],
        quizCorrectIndex: 1,
      },
      {
        id: 'lec-02',
        order: 2,
        moduleTitle: 'Módulo 2 · Modelo de Ingresos',
        title: 'Estructura de costos, punto de equilibrio y fijación de precios',
        durationMinutes: 45,
        content:
          'Fijar precios únicamente mirando a la competencia puede poner en riesgo la sostenibilidad de tu negocio.\n\nFórmula práctica del punto de equilibrio:\nPunto de equilibrio (unidades) = Costos Fijos Totales / (Precio de Venta Unitario - Costo Variable Unitario).\n\nConocer este número te indica exactamente cuántas ventas necesitas al mes para cubrir tus gastos operativos antes de generar utilidad neta.',
        videoUrl: '',
        quizQuestion:
          '¿Qué representa el punto de equilibrio en un emprendimiento?',
        quizOptions: [
          'El volumen de ventas donde los ingresos cubren exactamente los costos totales.',
          'El valor total del préstamo inicial solicitado al banco.',
          'El porcentaje máximo de descuento en temporada baja.',
          'La cantidad de seguidores necesarios para abrir un local físico.',
        ],
        quizCorrectIndex: 0,
      },
      {
        id: 'lec-03',
        order: 3,
        moduleTitle: 'Módulo 3 · Comercialización',
        title: 'Canales digitales y presentación efectiva de tu emprendimiento',
        durationMinutes: 35,
        content:
          'Un pitch claro en 3 minutos abre puertas con clientes, convocatorias y aliados institucionales.\n\nEstructura recomendada:\n1. Problema y contexto real.\n2. Tu solución y qué la hace diferente.\n3. Evidencia de avance o validación temprana.\n4. Modelo de ingresos y siguiente meta concreta.\n\nMantén tus canales de contacto actualizados con catálogo claro, tiempos de respuesta definidos y evidencia de calidad.',
        videoUrl: '',
        quizQuestion:
          '¿Qué elemento fortalece más la credibilidad de una presentación ante aliados?',
        quizOptions: [
          'Usar tecnicismos complejos difíciles de entender.',
          'Presentar evidencia real de validación con clientes o ventas iniciales.',
          'Leer diapositivas extensas palabra por palabra.',
          'Omitir los costos y hablar únicamente de proyecciones optimistas.',
        ],
        quizCorrectIndex: 1,
      },
    ],
  },
  {
    id: 'servicio-cliente-liderazgo',
    title: 'Excelencia en Servicio al Cliente y Comunicación Asertiva',
    slug: 'servicio-cliente-liderazgo',
    category: 'Servicio y Liderazgo',
    level: 'Básico',
    duration: '20 horas',
    instructorName: 'Psic. Diana Carolina Muñoz',
    priceLabel: 'Gratuito',
    summary:
      'Fortalece competencias de atención al ciudadano, manejo constructivo de objeciones, protocolo multicanal y liderazgo colaborativo.',
    description:
      'Pensado para equipos de atención, recepción, soporte y líderes de servicio. Desarrolla técnicas prácticas de escucha activa, resolución empática de conflictos, etiqueta digital y seguimiento posservicio para construir relaciones de confianza duraderas.',
    coverImage: '/assets/media/curso-servicio-cliente.jpg',
    isPublished: true,
    lessons: [
      {
        id: 'lec-01',
        order: 1,
        moduleTitle: 'Módulo 1 · Comunicación',
        title: 'Escucha activa y comunicación asertiva en la atención al público',
        durationMinutes: 30,
        content:
          'La comunicación asertiva equilibra respeto, claridad y firmeza sin caer en respuestas pasivas ni defensivas.\n\nTécnicas inmediatas:\n- Parafrasear la solicitud del usuario para confirmar comprensión ("Entiendo que necesita...").\n- Hablar en términos de solución ("Lo que podemos hacer de inmediato es...") en lugar de prohibiciones secas.\n- Cuidar el tono de voz, la postura y la claridad escrita en mensajes digitales.',
        videoUrl: '',
        quizQuestion:
          '¿Qué caracteriza una respuesta asertiva frente a una solicitud compleja?',
        quizOptions: [
          'Responder con claridad, respeto y orientando hacia una solución viable.',
          'Evitar dar fechas o información concreta para no comprometerse.',
          'Interrumpir al usuario para demostrar rapidez.',
          'Trasladar el caso sin explicar el siguiente paso.',
        ],
        quizCorrectIndex: 0,
      },
      {
        id: 'lec-02',
        order: 2,
        moduleTitle: 'Módulo 2 · Resolución de Conflictos',
        title: 'Protocolo en 4 pasos para atender reclamos con empatía',
        durationMinutes: 40,
        content:
          'Un reclamo bien atendido puede convertir una mala experiencia en fidelidad institucional.\n\nProtocolo HEA-S:\n1. Escuchar sin interrumpir y validar la emoción del usuario.\n2. Empatizar reconociendo el impacto del inconveniente.\n3. Actuar ofreciendo una alternativa clara y un plazo realista de respuesta.\n4. Seguimiento verificando que la solución realmente haya resuelto el caso.',
        videoUrl: '',
        quizQuestion:
          '¿Cuál debe ser el primer paso al recibir a una persona molesta por un inconveniente?',
        quizOptions: [
          'Justificar inmediatamente los errores internos del área.',
          'Escuchar sin interrumpir y validar su preocupación.',
          'Pedirle que regrese otro día cuando esté más tranquila.',
          'Cerrar la conversación para evitar discusiones.',
        ],
        quizCorrectIndex: 1,
      },
      {
        id: 'lec-03',
        order: 3,
        moduleTitle: 'Módulo 3 · Calidad Multicanal',
        title: 'Estándares de atención presencial, telefónica y digital',
        durationMinutes: 30,
        content:
          'La experiencia del usuario debe sentirse coherente sin importar si escribe por correo, llama por teléfono o asiste presencialmente.\n\nBuenas prácticas clave:\n- Saludo cordial identificando nombre e institución.\n- Mensajes digitales breves, bien redactados y con próximos pasos claros.\n- Registro ordenado de cada caso para evitar que el usuario repita su historia en cada contacto.',
        videoUrl: '',
        quizQuestion:
          '¿Por qué es importante registrar cada atención en un historial organizado?',
        quizOptions: [
          'Para hacer más largo el tiempo de atención.',
          'Para dar continuidad sin obligar al usuario a repetir su caso.',
          'Para reemplazar el saludo inicial.',
          'Para evitar responder por correo electrónico.',
        ],
        quizCorrectIndex: 1,
      },
    ],
  },
];
