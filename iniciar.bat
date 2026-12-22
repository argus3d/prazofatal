@echo off
rem Liga o servidor com o compilador JIT do PHP. Argumentos opcionais: porta e ip.
cd /d "%~dp0"
php -d zend_extension=opcache -d opcache.enable_cli=1 -d opcache.jit_buffer_size=64M -d opcache.jit=tracing servidor.php %*
pause
