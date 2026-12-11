import type { AccountStatus } from './types';

export interface DemoStudentSeed {
  uid: string;
  cedula: string;
  firstName: string;
  secondName: string;
  firstLastName: string;
  secondLastName: string;
  phone: string;
  birthDate: string;
  issueDate: string;
  contactEmail: string;
  program: string;
  accountStatus: AccountStatus;
}

export const DEMO_STUDENTS: DemoStudentSeed[] = [
  {
    uid: 'demo-student-01',
    cedula: '1061784512',
    firstName: 'María',
    secondName: 'Camila',
    firstLastName: 'Bolaños',
    secondLastName: 'Paredes',
    phone: '3124567890',
    birthDate: '2001-05-14',
    issueDate: '2019-06-02',
    contactEmail: 'maria.bolanos@ejemplo.edu.co',
    program: 'Herramientas Digitales',
    accountStatus: 'pending',
  },
  {
    uid: 'demo-student-02',
    cedula: '1061819304',
    firstName: 'Juan',
    secondName: 'Sebastián',
    firstLastName: 'Muñoz',
    secondLastName: 'Caicedo',
    phone: '3187429103',
    birthDate: '1999-11-23',
    issueDate: '2017-12-05',
    contactEmail: 'juan.munoz@ejemplo.edu.co',
    program: 'Gestión Administrativa',
    accountStatus: 'pending',
  },
  {
    uid: 'demo-student-03',
    cedula: '1002945618',
    firstName: 'Valentina',
    secondName: '',
    firstLastName: 'Ortega',
    secondLastName: 'Chicangana',
    phone: '3206194827',
    birthDate: '2003-02-09',
    issueDate: '2021-03-11',
    contactEmail: 'valentina.ortega@ejemplo.edu.co',
    program: 'Emprendimiento e Innovación',
    accountStatus: 'pending',
  },
  {
    uid: 'demo-student-04',
    cedula: '1061732098',
    firstName: 'Andrés',
    secondName: 'Felipe',
    firstLastName: 'Rojas',
    secondLastName: 'Vidal',
    phone: '3158932041',
    birthDate: '1998-08-30',
    issueDate: '2016-09-18',
    contactEmail: 'andres.rojas@ejemplo.edu.co',
    program: 'Servicio al Cliente y Liderazgo',
    accountStatus: 'approved',
  },
  {
    uid: 'demo-student-05',
    cedula: '1061765421',
    firstName: 'Laura',
    secondName: 'Sofía',
    firstLastName: 'Cerón',
    secondLastName: 'Narváez',
    phone: '3104829516',
    birthDate: '2000-04-17',
    issueDate: '2018-05-04',
    contactEmail: 'laura.ceron@ejemplo.edu.co',
    program: 'Formación Continua',
    accountStatus: 'approved',
  },
  {
    uid: 'demo-student-06',
    cedula: '1061890123',
    firstName: 'Carlos',
    secondName: 'Eduardo',
    firstLastName: 'Gómez',
    secondLastName: 'Tovar',
    phone: '3112049876',
    birthDate: '2002-09-03',
    issueDate: '2020-10-15',
    contactEmail: 'carlos.gomez@ejemplo.edu.co',
    program: 'Formación Continua',
    accountStatus: 'rejected',
  },
];
