-- Run after community-hardening.sql and the compatible frontend deployment.
update storage.buckets set public=false where id='gallery';
