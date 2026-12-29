// Conocimiento del vehículo: Chevrolet Tahoe 2016 4x4, 5.3L V8 L83.
// src: M = manual del propietario 2016, P = programa GM 2016, B = boletín GM, N = NHTSA, T = conocimiento técnico general (verificar en manual de taller)
const KB = {
  // u: r = detente, a = atender pronto, v = puede esperar
  codes: {
    P0300:{t:'Fallas de encendido en varios cilindros', u:'a', c:['Bujías o cables gastados','Bobina de encendido','Fuga de vacío','Inyector sucio o baja presión de combustible','Levantador AFM colapsado (cilindros 1, 4, 6 y 7)'], p:['Si la luz Check Engine parpadea, reduce la velocidad y detente: el catalizador se está dañando.','Busca un código P0301 a P0308: indica el cilindro.','Pasa la bobina y el cable de ese cilindro a otro. Si la falla se muda, esa pieza es la mala.','Revisa bujías: AC Delco 41-114, calibración 0.95 a 1.10 mm.','Si el cilindro es 1, 4, 6 o 7 y hay un tic-tic constante, no sigas cambiando piezas: pide la prueba de levantadores AFM.']},
    P0171:{t:'Mezcla pobre, banco 1', u:'a', c:['Fuga de vacío o manguera suelta','Sensor MAF sucio','Presión de combustible baja','Fuga de escape antes del sensor de O2'], p:['Mira el ajuste largo en Revisar: arriba de +10% confirma mezcla pobre.','Si baja al subir a 2500 rpm, casi siempre es fuga de vacío.','Limpia el MAF solo con limpiador específico para MAF.','Si empeora con carga, mide la presión de combustible.']},
    P0174:{t:'Mezcla pobre, banco 2', u:'a', c:['Fuga de vacío','MAF sucio','Presión de combustible baja'], p:['Si también sale P0171, la causa es común a los dos bancos: MAF, vacío o combustible.','Si sale solo, busca la fuga del lado del pasajero.']},
    P0172:{t:'Mezcla rica, banco 1', u:'a', c:['Inyector que gotea','Filtro de aire tapado','Válvula de purga EVAP abierta','Aceite contaminado con gasolina'], p:['Revisa el filtro de aire.','Huele la varilla del aceite: si huele a gasolina, cambia el aceite y busca el inyector que gotea.']},
    P0175:{t:'Mezcla rica, banco 2', u:'a', c:['Inyector que gotea','Válvula de purga EVAP abierta','Filtro de aire tapado'], p:['Mismo procedimiento que P0172, en el lado del pasajero.']},
    P0420:{t:'Catalizador con baja eficiencia, banco 1', u:'v', c:['Catalizador gastado','Fuga de escape','Sensor de O2 trasero','Fallas de encendido sin reparar'], p:['Repara primero cualquier P030x o mezcla: son lo que arruina el catalizador.','Busca fugas de escape con el motor frío.','Cambia el catalizador solo cuando lo demás esté descartado.']},
    P0430:{t:'Catalizador con baja eficiencia, banco 2', u:'v', c:['Catalizador gastado','Fuga de escape','Sensor de O2 trasero'], p:['Mismo procedimiento que P0420, en el lado del pasajero.']},
    P0442:{t:'Fuga pequeña de vapores (EVAP)', u:'v', c:['Tapón de gasolina flojo o empaque seco','Manguera agrietada','Válvula de ventilación'], p:['Aprieta el tapón hasta oír los clics y revisa el empaque.','Maneja unos días. Si vuelve, pide una prueba de humo.']},
    P0455:{t:'Fuga grande de vapores (EVAP)', u:'v', c:['Tapón mal cerrado','Manguera desconectada','Válvula de ventilación trabada'], p:['Revisa el tapón.','Si está bien, pide una prueba de humo.']},
    P0449:{t:'Circuito de la válvula de ventilación EVAP', u:'v', c:['Válvula de ventilación con polvo o corrosión','Conector dañado'], p:['Inspecciona la válvula y su conector, cerca del tanque.']},
    P0496:{t:'Flujo de purga EVAP cuando no debe haberlo', u:'v', c:['Válvula de purga trabada abierta'], p:['Síntoma típico: cuesta arrancar después de cargar gasolina.','Con el motor en marcha mínima, desconecta la manguera que viene del tanque en la válvula: no debe succionar.','Si succiona, cambia la válvula. Es un trabajo sencillo.']},
    P0521:{t:'Señal de presión de aceite fuera de rango', u:'r', c:['Nivel bajo de aceite','Sensor de presión','Malla bajo el sensor obstruida','Desgaste o falla de la bomba'], p:['Apaga el motor y revisa el nivel con la varilla.','Si el tablero marca presión baja, no lo enciendas: remólcalo.','Con nivel correcto, mide la presión con manómetro mecánico antes de cambiar el sensor.','Al cambiar el sensor, revisa la malla que lleva debajo.']},
    P0523:{t:'Sensor de presión de aceite, voltaje alto', u:'a', c:['Sensor dañado','Conector o cable'], p:['Revisa primero el nivel de aceite.','Confirma la presión real con manómetro.']},
    P06DD:{t:'Bomba de aceite de dos etapas trabada en un modo', u:'a', c:['Aceite sucio o de viscosidad incorrecta','Solenoide de la bomba','Cableado'], p:['Revisa nivel y fecha del último cambio. Usa dexos1 0W-20.','Si persiste, el solenoide está dentro del cárter: es trabajo de taller.']},
    P3401:{t:'Solenoide AFM, cilindro 1', u:'a', afm:1}, P3425:{t:'Solenoide AFM, cilindro 4', u:'a', afm:1}, P3441:{t:'Solenoide AFM, cilindro 6', u:'a', afm:1}, P3449:{t:'Solenoide AFM, cilindro 7', u:'a', afm:1},
    P0128:{t:'El motor no alcanza su temperatura', u:'v', c:['Termostato trabado abierto','Nivel de refrigerante bajo','Sensor de temperatura'], p:['Revisa el nivel en frío.','Mira el refrigerante en Revisar: si en carretera baja mucho, cambia el termostato.']},
    P0217:{t:'Motor sobrecalentado', u:'r', c:['Falta de refrigerante','Bomba de agua','Ventiladores','Termostato trabado cerrado'], p:['Detente en lugar seguro y apaga el motor.','Nunca abras el tanque de refrigerante caliente.','Ya frío, revisa nivel y fugas. No manejes hasta encontrar la causa.']},
    P0116:{t:'Sensor de temperatura del refrigerante, señal ilógica', u:'a', c:['Sensor','Conector','Refrigerante bajo'], p:['Con el motor frío, refrigerante y aire de admisión deben marcar casi lo mismo.']},
    P0101:{t:'Sensor de flujo de aire (MAF) fuera de rango', u:'a', c:['MAF sucio','Filtro mal puesto','Ducto de admisión roto'], p:['Revisa filtro (A3181C) y ducto.','Limpia el MAF con su limpiador específico.']},
    P0106:{t:'Sensor MAP fuera de rango', u:'a', c:['Fuga de vacío','Sensor MAP'], p:['Con encendido en ON y motor apagado, la presión del múltiple debe igualar a la barométrica.']},
    P0087:{t:'Presión baja en el riel de combustible', u:'a', c:['Bomba de baja presión o su módulo','Bomba de alta presión','Combustible malo'], p:['La inyección directa trabaja a presión muy alta: no aflojes líneas en casa.','Pide medir la presión de baja y de alta en taller.']},
    P0191:{t:'Sensor de presión del riel fuera de rango', u:'a', c:['Sensor','Cableado','Problema real de presión'], p:['Compara la presión medida y la solicitada con escáner de taller.']},
    P0011:{t:'Árbol de levas adelantado de más', u:'a', c:['Aceite bajo o sucio','Solenoide del variador (VVT)'], p:['Revisa y cambia el aceite si toca.','Si sigue, prueba el solenoide VVT.']},
    P0016:{t:'Cigüeñal y árbol de levas no coinciden', u:'r', c:['Cadena de distribución estirada','Variador VVT','Sensor'], p:['Evita manejar hasta revisar la distribución.']},
    P0335:{t:'Sensor de cigüeñal sin señal', u:'a', c:['Sensor','Cableado'], p:['Puede apagar el motor sin aviso. Atiéndelo antes de viajar.']},
    P0327:{t:'Sensor de detonación, señal baja', u:'v', c:['Sensor o conector'], p:['Usa gasolina de 87 octanos o más mientras se repara.']},
    P0135:{t:'Calentador del sensor de O2, banco 1', u:'v', c:['Sensor de O2','Fusible del sensor (90 o 100)'], p:['Revisa el fusible en el compartimiento del motor antes de comprar el sensor.']},
    P2135:{t:'Sensores de la mariposa no coinciden', u:'r', c:['Cuerpo de aceleración','Conector'], p:['Puede entrar en potencia reducida. Detente en lugar seguro.','Revisa el conector y el cuerpo de aceleración.']},
    P2138:{t:'Sensores del pedal no coinciden', u:'r', c:['Conjunto del pedal','Conector'], p:['Puede entrar en potencia reducida. Revisa el conector del pedal.']},
    P0506:{t:'Marcha mínima demasiado baja', u:'v', c:['Cuerpo de aceleración con carbón','Fuga de vacío'], p:['Limpia el cuerpo de aceleración.','Después puede hacer falta reaprender la marcha mínima con escáner.']},
    P0507:{t:'Marcha mínima demasiado alta', u:'v', c:['Fuga de vacío','Mariposa sucia'], p:['Busca mangueras sueltas y limpia el cuerpo de aceleración.']},
    P0562:{t:'Voltaje del sistema bajo', u:'a', c:['Batería vieja','Alternador','Bornes o tierras flojos'], p:['Haz la prueba de batería en Revisar, Códigos.','Limpia y aprieta bornes.']},
    P0700:{t:'La transmisión guardó un código', u:'a', c:['Falla en el módulo de transmisión'], p:['Es solo un aviso. Busca el código P07xx que lo acompaña.']},
    P0711:{t:'Sensor de temperatura de la transmisión', u:'a', c:['Sensor interno','Líquido bajo'], p:['Revisa el nivel en caliente, entre 71 y 93 °C.']},
    P0741:{t:'Convertidor de torque: el embrague patina', u:'a', c:['Embrague del convertidor gastado','Líquido degradado','Solenoide TCC'], p:['No sigas remolcando.','El boletín GM 20-NA-142 pide revisar el cárter: con partículas metálicas se cambia convertidor y filtro.','Arriba de 50,000 km, el boletín indica convertidor y filtro, no solo cambio de líquido.']},
    P0776:{t:'Solenoide de presión B de la transmisión', u:'a', c:['Líquido sucio','Módulo TEHCM'], p:['Revisa nivel y estado del líquido.','El TEHCM va dentro de la transmisión y requiere programación.']},
    C0561:{t:'Control de estabilidad desactivado por otro módulo', u:'a', c:['Señal inválida desde el motor'], p:['Normalmente es consecuencia: repara primero el código del motor.']},
    U0100:{t:'Sin comunicación con la computadora del motor', u:'r', c:['Batería baja','Fusible 101 o 74','Cableado CAN'], p:['Carga la batería y revisa bornes.','Revisa los fusibles del módulo del motor.']},
    U0121:{t:'Sin comunicación con el módulo ABS', u:'a', c:['Alimentación o tierra del módulo','Conector con corrosión'], p:['Frena con precaución: el ABS puede no actuar.','Revisa fusibles 2 y 35 del compartimiento del motor.']},
  },
  afm:{c:['Solenoide del conjunto VLOM','Cableado','Aceite sucio o nivel bajo'], p:['Revisa nivel y estado del aceite.','Si también hay falla de encendido en ese cilindro o un tic-tic, sospecha del levantador.','GM pide seguir el boletín 15-06-01-002 para los motores L83.']},
  groups:{P00:'Dosificación de aire y sensores',P01:'Combustible y aire',P02:'Inyectores',P03:'Encendido',P04:'Emisiones',P05:'Marcha mínima y sistemas auxiliares',P06:'Computadora del motor',P07:'Transmisión',P08:'Transmisión',P2:'Motor y combustible (código extendido)',P1:'Código propio de GM',P3:'Desactivación de cilindros u otro código de GM',C:'Frenos, dirección o suspensión',B:'Carrocería y bolsas de aire',U:'Comunicación entre módulos'},

  symptoms:[
    {k:'tic', t:'Tic-tic en el motor', u:'a', w:'Si es constante y viene con Check Engine, el sospechoso es un levantador AFM. Es la falla mayor más conocida de este motor.', p:['Revisa el nivel de aceite antes que nada.','Anota si suena solo en frío (a menudo escape) o siempre (válvulas).','Escanea: P0300 o fallas en los cilindros 1, 4, 6 o 7 apuntan al AFM.','No sigas manejando con falla de encendido: puede dañar el árbol de levas y el catalizador.'], b:'B: 19-NA-219'},
    {k:'vibra', t:'Vibra como si pisara un vibrador, entre 50 y 110 km/h', u:'a', w:'Suele ser el convertidor de torque al acoplarse.', p:['En un camino despejado, mantén la velocidad y roza el freno con el pie izquierdo un instante: si la vibración se corta, es el convertidor.','Pide abrir el cárter y buscar metal.','Arriba de 50,000 km GM indica cambiar convertidor y filtro.','Pregunta por la válvula térmica de derivación actualizada (21-NA-199).'], b:'B: 20-NA-142'},
    {k:'aire', t:'El aire acondicionado no enfría', u:'v', w:'En las Tahoe 2015 a 2017 el condensador se agrieta y pierde gas. GM lo cubrió con garantía especial (17336), ya vencida por tiempo.', p:['Busca manchas de aceite en el condensador, delante del radiador.','Pide prueba de fuga con tinte antes de recargar.','La etiqueta bajo el cofre indica tipo y cantidad de gas. No mezcles R134a con R1234yf.'], b:'B: 17336'},
    {k:'freno', t:'Pedal de freno duro', u:'r', w:'Hay un recall por pérdida de vacío en la asistencia de frenos (19V645).', p:['No manejes si el pedal está duro: la distancia de frenado aumenta.','Llama al distribuidor con tu VIN para ver si la reprogramación está pendiente.','Revisa también nivel de líquido y mangueras de vacío.'], b:'N: 19V645'},
    {k:'arranca', t:'No arranca o arranca lento', u:'a', w:'Empieza siempre por la batería.', p:['Mide el voltaje en reposo: 12.6 V es carga completa, menos de 12.2 V es batería descargada.','Limpia bornes y revisa la tierra del motor.','Si gira normal y no enciende, revisa combustible y códigos.','Si solo pasa después de cargar gasolina, sospecha de la válvula de purga (P0496).']},
    {k:'calienta', t:'Se calienta', u:'r', w:'Detente. Un motor de aluminio sobrecalentado se daña en minutos.', p:['Apaga el aire acondicionado y pon la calefacción al máximo mientras te orillas.','Apaga el motor y espera a que enfríe por completo.','Revisa el nivel, fugas en bomba y mangueras, y que giren los dos ventiladores (fusibles 116 y 123).']},
    {k:'consume', t:'Gasta mucha gasolina', u:'v', w:'Mira primero llantas, filtro y ajustes de combustible.', p:['Presión de llantas según la etiqueta de la puerta.','Ajuste largo entre -10 y +10%.','Refrigerante por encima de 85 °C ya caliente: si no llega, revisa el termostato.','Revisa que ningún freno arrastre.']},
    {k:'jala', t:'Jala hacia un lado o vibra el volante', u:'a', w:'En 2016 hubo un recall urgente por soldaduras del brazo de control superior (16V256).', p:['Confirma con tu VIN que ese recall se hizo.','Revisa presión de llantas, balanceo y alineación.','Si jala al frenar, revisa mordazas y discos.'], b:'N: 16V256'},
    {k:'rechina', t:'Rechinido o golpe abajo en 4x4', u:'r', w:'Un ruido de molienda en la caja de transferencia puede anteceder a un bloqueo de ruedas.', p:['Deja de manejar y revisa el nivel del líquido (1.5 L, DEXRON-VI).','Pregunta por el recall 26V289, sobre todo si alguna vez le cambiaron la caja.','Con piso seco usa 2 altas, nunca 4 altas fijo.'], b:'N: 26V289'},
    {k:'potencia', t:'"Potencia reducida" en el tablero', u:'r', w:'La computadora limita el motor porque desconfía del acelerador.', p:['Detente, apaga dos minutos y vuelve a encender.','Escanea: P2135 apunta a la mariposa y P2138 al pedal.','Revisa la batería y las tierras.']},
    {k:'cambios', t:'Cambios bruscos o tardíos', u:'a', w:'Puede ser líquido degradado, temperatura alta o la válvula térmica.', p:['Revisa el nivel en caliente (71 a 93 °C) con la varilla.','Vigila la temperatura de transmisión en Revisar.','El boletín 21-NA-199 trata la válvula térmica actualizada.'], b:'B: 21-NA-199'},
  ],

  // km y años: programa GM 2016. "sev" = GM solo lo pide en uso severo (remolque, montaña, calor con tráfico)
  maint:[
    {id:'aceite', t:'Aceite y filtro', km:12000, y:1, d:'7.6 L, dexos1 0W-20, filtro PF63. Antes si lo pide el tablero.', how:['Motor tibio, piso nivelado y torres de seguridad. Nunca trabajes debajo solo con el gato.','Drena, cambia el filtro y unta aceite en su empaque.','Agrega cerca de 7 L, enciende un minuto, apaga, espera y completa con la varilla. El exceso también daña.','Reinicia la vida del aceite: encendido en ON con el motor apagado, abre "Vida útil restante del aceite" y mantén el botón de confirmar hasta ver 100%.','Otra forma: en ON, pisa el acelerador a fondo lento 3 veces en 5 segundos.']},
    {id:'llantas', t:'Rotación de llantas', km:10000, d:'Tuercas a 190 N·m (140 lb·pie).', how:['Aprieta en estrella, con la llanta apenas tocando el piso.','Reaprieta después de unos 80 km.']},
    {id:'cabina', t:'Filtro de cabina', km:36000, y:2, d:'CF188 (GM 22808781).', how:['Va detrás de la guantera.','Respeta la flecha de flujo de aire.']},
    {id:'motor', t:'Filtro de aire del motor', km:72000, y:4, d:'A3181C (GM 22845992).', how:['Abre la caja, limpia el fondo y asienta bien el filtro.','Con polvo, revísalo en cada cambio de aceite.']},
    {id:'frenos', t:'Líquido de frenos', km:72000, y:3, d:'DOT 3.', how:['Purga las cuatro ruedas sin dejar vacío el depósito.','Si entra aire al ABS, se necesita escáner para purgarlo. Si no tienes experiencia, déjalo al taller.']},
    {id:'atf', t:'Líquido de transmisión y filtro', km:72000, sev:1, d:'DEXRON-VI.', how:['Baja el cárter, busca metal, cambia filtro y empaque.','Ajusta el nivel con la varilla en caliente, entre 71 y 93 °C.']},
    {id:'transfer', t:'Líquido de caja de transferencia', km:72000, sev:1, d:'1.5 L, DEXRON-VI.', how:['Afloja primero el tapón de llenado y después el de drenado.','Llena hasta el borde del orificio.']},
    {id:'bujias', t:'Bujías, y revisar cables', km:156000, d:'41-114 (GM 12622441), 0.95 a 1.10 mm.', how:['Solo con el motor frío: las culatas son de aluminio.','Gira la funda del cable antes de jalarla.','Enrosca a mano y termina con torquímetro según el manual de taller.']},
    {id:'refri', t:'Refrigerante', km:240000, y:5, d:'16.5 L, DEX-COOL al 50/50.', how:['Solo en frío.','Usa agua desmineralizada y purga el aire.','El refrigerante es tóxico para mascotas: recógelo todo.']},
    {id:'bandas', t:'Inspección de bandas', km:240000, y:10, d:'Buscar grietas y deshilachado.', how:['Con el motor apagado, revisa la cara acanalada.','Si hay grietas o ruido, cambia banda y revisa el tensor.']},
    // Desgaste: el manual no fija kilometraje; las cifras son la orientación general de Chevrolet, salvo la edad de las gomas.
    {id:'gomas', wear:1, t:'Gomas (llantas)', km:48000, y:6, d:'Cámbialas con 1.6 mm de dibujo o menos, o a los 6 años aunque se vean bien. Cuenta también la de repuesto.', how:['La fecha son los últimos 4 dígitos del código TIN: 2319 es la semana 23 de 2019.','Pide el mismo código TPC del costado: ayuda a conservar el consumo.','Alinea y balancea al montarlas.']},
    {id:'pastillas', wear:1, t:'Pastillas y discos de freno', km:64000, d:'El primer cambio suele llegar entre 64,000 y 96,000 km. En tapones puede ser antes.', how:['Chirrido, vibración o pedal largo: revísalos ya.','Mide pastillas y discos en las cuatro ruedas.','Si suena metal con metal, no la manejes.']},
    {id:'bateria', wear:1, t:'Batería', km:96000, y:4, d:'Dura unos 4 a 5 años. El calor la acorta.', how:['Haz la prueba de batería en Revisar, Códigos.','Limpia los bornes y pide una prueba de carga antes de comprar.','Pide el reemplazo por VIN para acertar el tamaño.']},
    {id:'amort', wear:1, t:'Amortiguadores: inspección', km:96000, d:'Revisarlos entre 96,000 y 120,000 km.', how:['Busca fugas, rebote o gomas gastadas disparejo.','Antes de comprar, confirma si tu versión lleva suspensión magnética: las piezas son distintas.']},
    {id:'mangueras', wear:1, t:'Bandas y mangueras: revisión temprana', km:112000, d:'Orientación general de Chevrolet. Con calor constante conviene no esperar a la inspección del programa.', how:['En frío, aprieta las mangueras: ni blandas ni quebradizas.','Busca fugas en las uniones y grietas en la banda.']},
  ],

  specs:[
    ['Motor','5.3L V8 L83, inyección directa, VVT y AFM','N'],['Tracción','4x4','N'],['Aceite del motor','7.6 L con filtro, dexos1 0W-20','M'],['Filtro de aceite','AC Delco PF63','M'],['Refrigerante','16.5 L, DEX-COOL 50/50','M'],
    ['Transmisión','DEXRON-VI','M'],['Caja de transferencia','1.5 L, DEXRON-VI','M'],['Diferencial trasero','Sintético 75W-85','M'],['Diferencial delantero','Sintético 75W-90','M'],['Frenos','DOT 3','M'],
    ['Tanque','98.4 L','M'],['Gasolina','Sin plomo, 87 octanos o más en escala de EE. UU. En República Dominicana, premium (95 RON)','M'],['Tuercas de rueda','190 N·m (140 lb·pie)','M'],['Bujías','41-114, 0.95 a 1.10 mm','M'],['Limpiaparabrisas','55 cm delanteros, 33 cm trasero','M'],
    ['Focos','Baja H11 LL (base), alta 9005 LL, reversa 921','M'],['Presión de llantas','La de la etiqueta de la puerta del conductor','M'],
  ],
  fuses:[
    ['Compartimiento del motor, lado del conductor',[['2','Bomba del ABS'],['6','Control 4x4 de la caja de transferencia'],['10','Freno de estacionamiento eléctrico'],['25','Módulo de la bomba de combustible'],['30','Limpiaparabrisas'],['34 y 49','Luces de reversa'],['35','Válvulas del ABS'],['36','Frenos de remolque'],['60','Aire acondicionado'],['74','Encendido del módulo del motor'],['76','Encendido de la transmisión'],['84','Relevador de marcha/arranque'],['87','Motor'],['88','Inyectores A, impares'],['89','Inyectores B, pares'],['90','Sensor de oxígeno B'],['91','Control del acelerador'],['93','Claxon'],['94','Faros de niebla'],['95','Luces altas'],['100','Sensor de oxígeno A'],['101','Módulo de control del motor'],['102','Módulo de motor / transmisión'],['104 y 112','Motor de arranque y su relevador'],['114 y 115','Lavaparabrisas delantero y trasero'],['116','Ventilador izquierdo'],['123','Ventilador derecho']]],
    ['Tablero, borde izquierdo',[['4','Toma de 12 V n.º 1'],['50','Toma de 12 V n.º 2'],['19','Módulo de carrocería 1'],['27','Conector OBD y asiento del conductor'],['28','Entrada sin llave y climatización'],['37','Volante con calefacción'],['39','Cuadro de instrumentos'],['43','Puertas izquierdas'],['44','Asiento del conductor']]],
    ['Tablero, borde derecho',[['4','Toma de 12 V n.º 4'],['50','Toma de 12 V n.º 3'],['8','Guantera'],['12','Controles del volante'],['20','Entretenimiento trasero'],['21','Quemacocos'],['28','Sensores de obstáculos y USB'],['29','Radio'],['44','Ventana derecha'],['45','Ventilador delantero'],['48','Amplificador'],['49','Asiento delantero derecho']]],
    ['Área de carga, panel izquierdo',[['2 y 3','Asientos traseros con calefacción'],['4','Espejos con calefacción'],['7','Vidrio trasero'],['9','Limpiador trasero'],['10','Ventilador trasero'],['12','Módulo de puerta trasera'],['13','Tercera fila'],['14','Toma trasera'],['15','Desempañador trasero']]],
  ],
  vin:'1GNSK7KC6GR153806',
  recalls:[
    {n:'26V289', t:'Caja de transferencia sin tubo de aceite', u:'r', d:'Las ruedas pueden bloquearse. Aviso de no conducir. Solo afecta a 66 vehículos; los Tahoe de 2016 incluidos son los que recibieron una caja de reemplazo.'},
    {n:'16V256', t:'Brazos de control superiores', u:'r', d:'Soldadura insuficiente: puede perderse la dirección. Aviso de no conducir hasta reparar.'},
    {n:'19V645', t:'Asistencia de frenos', u:'a', d:'La bomba de vacío pierde fuerza y el pedal se endurece. Se corrige con reprogramación.'},
    {n:'19V761', t:'Frenado involuntario en 4x4', u:'a', d:'Solo con eje trasero 3.08. Reprogramación del módulo de frenos.'},
    {n:'16V651 y 17V437', t:'Bolsas de aire frontales', u:'a', d:'Podrían no desplegarse. Pregunta por la segunda actualización, 17V437.'},
    {n:'18V291 y 21V245', t:'Cable del cinturón del conductor', u:'v', d:'Dirigido sobre todo a versiones policiales y de servicio especial.'},
  ],
  tune:[
    {t:'Reducir el riesgo del AFM', d:'Cambia el aceite entre 5,000 y 8,000 km, siempre dexos1 0W-20. Hay dispositivos que se enchufan al puerto OBD y mantienen los 8 cilindros activos. Evitan la conmutación, pero no reparan un levantador dañado, suben algo el consumo y ocupan el puerto.'},
    {t:'Enfriar la transmisión', d:'Pregunta por la válvula térmica actualizada (boletín 21-NA-199). Si remolcas, usa siempre el modo de remolque.'},
    {t:'Recuperar respuesta y ralentí', d:'Limpia el cuerpo de aceleración y el MAF, cada uno con su producto. Revisa el filtro y busca fugas de vacío.'},
    {t:'Bajar el consumo', d:'Abre Gasolina: mide tu gasto y te dice qué corregir primero.'},
    {t:'Reprogramar el motor', d:'Esta app no lo hace. Un ELM327 no sirve para grabar la computadora con seguridad, y un error puede dejarla inservible. Si te interesa, acude a un preparador con equipo dedicado y copia del archivo original.'},
  ],
  // Consejos del manual del propietario 2016 (página impresa) y su adaptación local
  eco:[
    ['Usa gasolina premium','El manual pide 87 octanos en la escala de EE. UU.; con menos puede dañarse el motor y subir el consumo. La regular dominicana es 89 RON, unos 84 o 85 en esa escala. La premium, 95 RON, cumple.','Manual, pág. 338; NORDOM 476'],
    ['Maneja en 2H sobre pavimento seco','Deja AUTO para lluvia fuerte y 4H para lodo o arena. En 2H el eje delantero va desconectado.','Manual, pág. 303'],
    ['Acelera y frena suave','Evita acelerones y frenazos, y usa el control de velocidad en autopista.','Manual, pág. 33'],
    ['No esperes con el motor encendido','Evita el motor en marcha durante paradas largas. Combina varias vueltas en una salida.','Manual, pág. 33'],
    ['Aire acondicionado en recirculación','Enfría más rápido y gasta menos en clima cálido.','Manual, pág. 255'],
    ['Apaga el modo remolque sin carga','Vacía, la camioneta gasta más en ese modo.','Manual, pág. 354'],
    ['Conserva el deflector delantero','Quitar el labio de aire bajo la defensa aumenta el consumo.','Manual, pág. 268'],
    ['Gomas con presión correcta','Mídelas en frío y usa la etiqueta de la puerta del conductor.','Manual, págs. 33 y 417'],
  ],
  links:[
    ['Precio semanal de los combustibles','https://combustibles.do/','República Dominicana, con datos del MICM'],
    ['Manual del propietario 2016 en español (PDF, 517 páginas)','https://manuals.opinautos.com/published/Chevrolet-Tahoe_2016_ES-MX_MX_7fecfd1d5c.pdf','Edición de GM para México, alojada por Opinautos'],
    ['Programa de mantenimiento GM 2016 (PDF)','https://www.chevrolet.com/ownercenter/content/dam/gmownercenter/gmna/dynamic/manuals/2016/Chevrolet/Tahoe/2016%20Chevrolet%20Tahoe.pdf','Chevrolet, en inglés'],
    ['Manual de taller GM (Service Information)','https://www.gmparts.com/trade-professionals/service-repair-manuals','De pago: 22 USD por 3 días'],
    ['Buscar recalls con tu VIN','https://www.nhtsa.gov/recalls','NHTSA, gratis'],
    ['Boletín 19-NA-219: fallas de encendido y tic-tic','https://static.nhtsa.gov/odi/tsbs/2023/MC-10234141-0001.pdf','GM, en inglés'],
    ['Boletín 20-NA-142: vibración del convertidor','https://static.nhtsa.gov/odi/tsbs/2022/MC-10214858-0001.pdf','GM, en inglés'],
  ],
};
for (let i = 1; i <= 8; i++) { const afm = [1, 4, 6, 7].includes(i); KB.codes['P030' + i] = {t:`Falla de encendido en el cilindro ${i}`, u:'a',
  c:['Bujía o cable del cilindro ' + i, 'Bobina ' + i, 'Inyector ' + i, ...(afm ? ['Levantador AFM: este cilindro lo tiene'] : ['Compresión baja o válvula'])],
  p:[`El cilindro ${i} está en el lado del ${i % 2 ? 'conductor' : 'pasajero'}, el n.º ${Math.ceil(i / 2)} desde el frente.`, 'Pasa la bobina y el cable a otro cilindro, borra el código y prueba. Si la falla se muda, esa pieza es la mala.', 'Si no se muda, prueba bujía, luego inyector y compresión.', ...(afm ? ['Si hay tic-tic constante, pide revisar el levantador AFM antes de gastar en piezas (boletín 19-NA-219).'] : [])]}; }

// Une códigos y datos en vivo para explicar qué pasa. Umbrales orientativos, no de GM.
const Brain = {
  code(c) {
    const k = KB.codes[c];
    if (k) return {c:[], p:[], ...(k.afm ? KB.afm : {}), ...k, known:true};
    const g = KB.groups[c.slice(0, 3)] || KB.groups[c.slice(0, 2)] || KB.groups[c[0]] || 'Sistema no identificado';
    return {t:g, u:'a', c:[], p:['Este código no está en la guía. Busca su descripción exacta para GM en el manual de taller antes de cambiar piezas.'], known:false};
  },
  live(v) {
    const r = [], add = (u, t, d, ya = u === 'r') => r.push({u, c:u, t, d, ya}), run = v.rpm > 400;
    if (v.ect >= 118) add('r', 'Motor sobrecalentado', 'Oríllate y apaga el motor. No abras el tanque de refrigerante caliente.');
    else if (v.ect >= 110) add('a', 'Refrigerante caliente', 'Baja la carga y vigila. Revisa nivel y ventiladores cuando enfríe.', true);
    if (v.tft >= 125) add('r', 'Transmisión muy caliente', 'Detente en P con el motor encendido hasta que baje.');
    else if (v.tft >= 110) add('a', 'Transmisión caliente', 'Reduce velocidad o carga. Si se repite, revisa líquido y válvula térmica.');
    if (v.oil >= 135) add('a', 'Aceite muy caliente', 'Baja la carga y revisa el nivel al detenerte.');
    if (run && v.oilp != null && v.oilp < 70 && v.ect > 60) add('r', 'Presión de aceite baja', 'Confirma con el indicador del tablero. Si coincide, apaga el motor y revisa el nivel.');
    if (v.volt != null) {
      if (run && v.volt < 12) add('a', 'El alternador no está cargando bien', 'Con motor encendido, menos de 12 V sostenidos apunta a alternador, banda o cables.');
      if (run && v.volt > 15.7) add('a', 'Voltaje de carga alto', 'Puede dañar módulos. Revisa el alternador.');
      if (!run && v.rpm != null && v.volt < 12) add('a', 'Batería baja', 'Cárgala y vuelve a medir.');
    }
    if (run && v.ect > 75) {
      const b = [1, 2].map(i => v['ltft' + i] == null ? null : v['ltft' + i] + (v['stft' + i] || 0));
      const lean = b.map(x => x != null && x > 15), rich = b.map(x => x != null && x < -15);
      if (lean[0] && lean[1]) add('a', 'Mezcla pobre en los dos bancos', 'Causa común: MAF sucio, fuga de vacío o presión de combustible.');
      else lean.forEach((x, i) => x && add('a', 'Mezcla pobre, banco ' + (i + 1), 'Busca fuga de vacío o de escape de ese lado.'));
      rich.forEach((x, i) => x && add('a', 'Mezcla rica, banco ' + (i + 1), 'Revisa inyectores, purga EVAP y filtro de aire.'));
    }
    return r;
  },
  summary(s) {
    const all = [...new Set([...s.stored, ...s.pending].map(x => x.code))], r = [], has = c => all.includes(c);
    const cyl = all.filter(c => /^P030[1-8]$/.test(c)).map(c => +c[4]);
    if (cyl.length && cyl.every(c => [1, 4, 6, 7].includes(c))) r.push({u:'a', t:'Las fallas están solo en cilindros con AFM', d:`Cilindro ${cyl.join(', ')}. Descarta bobina, cable y bujía primero, que es barato. Si la falla no se muda, pide la prueba del levantador.`});
    else if (cyl.length > 1) r.push({u:'a', t:'Fallan varios cilindros', d:'Piensa en una causa común: combustible, vacío o bujías con la misma edad.'});
    if (has('P0171') && has('P0174')) r.push({u:'a', t:'Mezcla pobre en los dos bancos', d:'Empieza por el MAF y las fugas de vacío, no por los sensores de O2.'});
    if ((has('P0420') || has('P0430')) && all.some(c => /^P030/.test(c))) r.push({u:'a', t:'No cambies el catalizador todavía', d:'Repara primero la falla de encendido: es lo que lo está dañando.'});
    if (all.filter(c => c[0] === 'U').length > 1) r.push({u:'a', t:'Varios módulos perdieron comunicación', d:'Revisa batería, bornes y tierras antes de pensar en un módulo.'});
    return r;
  },
  vin(v) {
    if (v.length !== 17) return null; if (v === KB.vin) return 'Es tu Tahoe 2016 4x4 5.3L.';
    return /^1GNSK7KC.G/.test(v) ? 'Coincide: Tahoe 2016 4x4 5.3L' : 'Este VIN no corresponde a una Tahoe 2016 4x4 5.3L. La guía puede no aplicar.';
  },
};
if (typeof module !== 'undefined') module.exports = {KB, Brain};
