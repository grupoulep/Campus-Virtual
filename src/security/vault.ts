import { decodePayload } from './cipher';

export interface OrgVault {
  nit: string;
  legalRep: string;
  addressShort: string;
  addressFull: string;
  phonesDash: string;
  phonesSlash: string;
  phoneMain: string;
  phonePlaceholder: string;
  emailContact: string;
  emailAdmin: string;
  emailLegal: string;
  formAction: string;
  websiteUrl: string;
  privacyUrlText: string;
  schedule: string;
}

export interface MediaVault {
  logoPrimary: string;
  logoFooter: string;
  patternBg: string;
  campusHero: string;
  colombiaMap: string;
}

const B_ORG = "EEVXiIQ+HkZWOBe5VRSKM5U4ap9IP1a2EfXk96WtgTxr8kZHROsQTa4GJ4VzMF88J/V5VBz5fSK3l3baE6qEgogKemPQOrbw0LfhNrQl7+jdJC5bJ6t4Ss+VXVLCr1E+RRZnV5yUaXo3/D0Wn/g25fI9gm5sZdnVxKMD5QFJROWJfRZwU2OuwhJ+SlGPwmmJDaA1hCgH/RmQxliiIWksd2VFA9c2ZwpUMRgREe+By5g02IxywP6FHAe4X3ARXXpDxw+dOUS5iWW472kxoeznZhQaPXiK8mv2otVoY/DFCUHNFl5ig55aqtNfCqq1iEFBU7dItxwov7UGVCZBn+25wIRXmpDWcsXYHxANAzXuMm2ngEi/rfPUiZC+A+YLN+LwKaQk0FaNC/PdeCHxRve3C8Y2dTxwtRl4+MFOnj7tnopbO/HRsHV44ovHwNmwEKLGBrZUTH6JilLC9x/RcKuAJyLawaQjsDwx9NXWHD+IYFEULo84MkJ4/x00i8FmyNzogAbGGuYbdoTMZL8LgxXA6ZLCs1+w9iJvKUHxfXdmB574I1iLMYsFUCT131jUCcY5TUaJejtqK0JC43uPne3XXg1/EKppQnKr0ZZVTWgItZVEIguNZGY+THfEvvKpmLGuAAFVUPC41UpCBX9Ij36ExrjfCerf8d+qr/ySynTYZ2Fb4mFWq7a9KrACnik/jG/ekOJhhGpeEMjBVJWxVg5Avdr86zXrhYSRUMG7LDxqYWKgRJ1q3Ibc730EvgRKLruoJYpBes38gwwXE2/y26Ew0fwreD2JWFVTG1qudeZTDYt27WljjXFJgRmk3ewU0quetcpGJRaui9RDYE0ShM6GgLKZTTN8gedjwFpyDJ6mgqXZbiKNHPYvVUDpFazFgK4HTzWgmBfKTCtYhG+psa4grSqxpVUwSjA4bwiB/WSofNczc/kfba4DOcaX6N5sgQQiGiXnE6/CGgae6w4jcLz75ec9";
const B_MEDIA = "kKgsev9Gz9751eVzPcNTaCkKYq/xc3ezlOlT2OmGwkx6HF/q+RUJbJx+PQmL6KIwr1DWEvZx+HgpsaNUOCdaTkxv1jvqdfKIqRkIGPbk2GiOkb7YNrYJLpEjT/+qarvsVBROKB8VvQvAuL2BkdOYooUX9P0Da8kgrIGioZ8hrnApYU1Ty+kvH/WL3NG5ZP0Y8PUZFFzMt72toAgEhBUoy6QKQSiRFjkh8etVyI8XvoE15+OsK+EhoGYRvnIBSBXN1KOe2ptYrd7+HFkm/KKh41xgWClAr8qZQ1iIT6EwimwDr4PBDucWOo6M7Gl87CfumtwV69VexycvAW/yqxG2144ijWrZlcC+w6lwUg==";

let _org: OrgVault | null = null;
let _media: MediaVault | null = null;

export function getOrgData(): OrgVault {
  if (!_org) _org = decodePayload<OrgVault>(B_ORG);
  return _org;
}

export function getMediaData(): MediaVault {
  if (!_media) _media = decodePayload<MediaVault>(B_MEDIA);
  return _media;
}
