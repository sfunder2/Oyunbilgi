'use strict';
// Kullanıcıya olduğu gibi gösterilebilecek (Türkçe, güvenli) iş kuralı hataları.
class DomainError extends Error {}
module.exports = { DomainError };
