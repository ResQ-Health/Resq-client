const trimTrailingSlashes = (url) => url.replace(/\/+$/, '');

const getFrontendUrl = () => {
    const isProduction = process.env.NODE_ENV === 'production';
    const configuredUrl = isProduction
        ? process.env.PRODUCTION_FRONTEND_URL ||
          process.env.FRONTEND_URL ||
          process.env.PATIENT_PORTAL_URL ||
          process.env.PATIENT_FRONTEND_URL ||
          process.env.STAGING_URL
        : process.env.DEV_FRONTEND_URL || process.env.PATIENT_FRONTEND_URL;

    return trimTrailingSlashes(
        configuredUrl || (isProduction ? 'https://resqhealth.africa' : 'http://localhost:5174')
    );
};

module.exports = { getFrontendUrl };
