from django.urls import path
from . import views
urlpatterns=[path('healthz',views.health),path('signed-out',views.signed_out),path('session',views.session),path('logout',views.logout),path('',views.home),path('nodes/<slug:node>/admin',views.shell),path('nodes/<slug:node>/admin/<slug:endpoint>',views.api),path('assets/admin/<path:path>',views.asset)]
