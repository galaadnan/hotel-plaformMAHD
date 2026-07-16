{
	# Disable automatic HTTPS; TLS is configured separately for production.
	auto_https off
	# Disable the Caddy admin API endpoint on all interfaces.
	admin off
}

:80 {
	# Security headers applied to every response
	header {
		X-Content-Type-Options "nosniff"
		X-Frame-Options "DENY"
		X-XSS-Protection "1; mode=block"
		Referrer-Policy "strict-origin-when-cross-origin"
		-Server
	}

	# All traffic is forwarded to Next.js.
	# n8n, MinIO admin, Redis, and PostgreSQL have no route here.
	reverse_proxy nextjs:3000 {
		header_up X-Forwarded-For {remote_host}
		header_up X-Forwarded-Proto {scheme}
		header_up Host {host}
	}
}
